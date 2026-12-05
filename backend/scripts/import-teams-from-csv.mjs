import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

/**
 * Bulk Team & IDP Generator for Protocol Zero
 *
 * Supports:
 * 1) Flat CSV: team_name, full_name, email, phone, reg_no
 * 2) Google Form Responses CSV (with Team Leader + repeated Member blocks)
 *
 * Usage:
 *   node backend/scripts/import-teams-from-csv.mjs "path/to/teams.csv" [--dry-run]
 */

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return {};
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const env = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    env[key] = val;
  }
  return env;
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function generatePassword(length = 6) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let out = 'PZ-';
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function escapeCsv(val) {
  const s = String(val ?? '');
  return `"${s.replace(/"/g, '""')}"`;
}

/**
 * Extracts teams & members from either a Google Form CSV (repeated member columns)
 * or a flat CSV (one row per member).
 */
function extractTeamsFromCsv(content) {
  const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const rawHeaders = parseCsvLine(lines[0]).map((h) => h.trim());
  const normHeaders = rawHeaders.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
  const isGoogleForm = rawHeaders.some((h) => h.toLowerCase().includes("team leader's"));

  const teamsMap = new Map();

  if (isGoogleForm) {
    const teamNameIdx = normHeaders.findIndex((h) => h === 'team_name');
    const leaderNameIdx = normHeaders.findIndex((h) => h.startsWith('team_leader_s_full_name'));
    const leaderRegIdx = normHeaders.findIndex((h) => h.startsWith('team_leader_s_registration_number'));
    const leaderEmailIdx = normHeaders.findIndex((h) => h.startsWith('team_leader_s_university_email'));
    const leaderPhoneIdx = normHeaders.findIndex((h) => h.startsWith('team_leader_s_contact_number'));

    // Find all member name columns and pair with their adjacent RegNo / Email / Contact columns
    const memberNameIndices = [];
    normHeaders.forEach((h, idx) => {
      if (idx > leaderPhoneIdx && (h.includes('member') && h.includes('name'))) {
        memberNameIndices.push(idx);
      }
    });

    for (const line of lines.slice(1)) {
      const cols = parseCsvLine(line);
      const teamName = (cols[teamNameIdx] || '').trim();
      const leaderName = (cols[leaderNameIdx] || '').trim();
      const leaderReg = (cols[leaderRegIdx] || '').trim().toUpperCase().replace(/\s+/g, '');
      const leaderEmail = (cols[leaderEmailIdx] || '').trim().toLowerCase();
      const leaderPhone = (cols[leaderPhoneIdx] || '').trim();

      if (!teamName || !leaderName || !leaderEmail) continue;

      if (!teamsMap.has(teamName)) {
        teamsMap.set(teamName, []);
      }

      const members = teamsMap.get(teamName);
      const seenEmails = new Set(members.map((m) => m.email));

      if (!seenEmails.has(leaderEmail)) {
        members.push({
          fullName: leaderName,
          email: leaderEmail,
          phone: leaderPhone,
          regNo: leaderReg,
          isLeader: true
        });
        seenEmails.add(leaderEmail);
      }

      // Scan remaining columns for member entries (Name, RegNo, Email, Phone)
      for (const mIdx of memberNameIndices) {
        const mName = (cols[mIdx] || '').trim();
        if (!mName) continue;

        // Look ahead up to 6 columns for an email containing '@'
        let mEmail = '';
        let mReg = '';
        let mPhone = '';
        for (let offset = 1; offset <= 6 && mIdx + offset < cols.length; offset++) {
          const h = normHeaders[mIdx + offset] || '';
          const val = (cols[mIdx + offset] || '').trim();
          if (!val) continue;
          if (h.includes('email') && val.includes('@') && !mEmail) {
            mEmail = val.toLowerCase();
          } else if (h.includes('registration_number') && !mReg) {
            mReg = val.toUpperCase().replace(/\s+/g, '');
          } else if (h.includes('contact_number') && !mPhone) {
            mPhone = val;
          }
        }

        if (mName && mEmail && !seenEmails.has(mEmail)) {
          members.push({
            fullName: mName,
            email: mEmail,
            phone: mPhone,
            regNo: mReg,
            isLeader: false
          });
          seenEmails.add(mEmail);
        }
      }
    }
  } else {
    // Flat CSV mode
    for (const line of lines.slice(1)) {
      const values = parseCsvLine(line);
      const r = {};
      normHeaders.forEach((h, idx) => {
        r[h] = values[idx] ?? '';
      });

      const teamName = (r.team_name || r.team || r.teamname || '').trim();
      const fullName = (r.full_name || r.member_name || r.participant_name || r.name || '').trim();
      const email = (r.email || r.email_address || r.mail || '').trim().toLowerCase();
      const phone = (r.phone || r.phone_number || r.mobile || '').trim();
      const regNo = (r.leader_reg_no || r.reg_no || r.regno || r.registration_no || '')
        .trim()
        .toUpperCase()
        .replace(/\s+/g, '');

      if (!teamName || !fullName || !email) continue;
      if (!teamsMap.has(teamName)) teamsMap.set(teamName, []);
      teamsMap.get(teamName).push({ fullName, email, phone, regNo, isLeader: false });
    }
  }

  return teamsMap;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const csvArg = args.find((a) => !a.startsWith('--'));

  if (!csvArg) {
    console.error('Usage: node backend/scripts/import-teams-from-csv.mjs <path-to-teams.csv> [--dry-run]');
    process.exit(1);
  }

  const csvPath = path.resolve(process.cwd(), csvArg);
  if (!fs.existsSync(csvPath)) {
    console.error(`CSV file not found: ${csvPath}`);
    process.exit(1);
  }

  const teamsMap = extractTeamsFromCsv(fs.readFileSync(csvPath, 'utf8'));
  if (teamsMap.size === 0) {
    console.error('No valid team rows found in CSV.');
    process.exit(1);
  }

  console.log(`Parsed ${teamsMap.size} unique teams from CSV.`);

  if (dryRun) {
    let idx = 1;
    let totalMembers = 0;
    for (const [teamName, members] of teamsMap.entries()) {
      const leaderRegNo = members.find((m) => m.regNo)?.regNo || '';
      const pass = leaderRegNo ? `${leaderRegNo}.aic` : '(random)';
      const username = `PZ-T${String(idx++).padStart(3, '0')}`;
      totalMembers += members.length;
      console.log(`[DRY RUN] ${teamName} | ${username} | ${pass} | ${members.length} members`);
    }
    console.log(`\nTotal teams: ${teamsMap.size}, Total participants: ${totalMembers}`);
    return;
  }

  const env = { ...loadEnvFile(path.resolve(process.cwd(), '.env')), ...process.env };
  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  const { count: existingTeamCount } = await supabase
    .from('teams')
    .select('id', { count: 'exact', head: true });
  let teamSeq = (existingTeamCount || 0) + 1;

  const outputLines = ['Team Name,Team Username,Team Password,Leader RegNo,Member Count,Participant Codes,Member Emails'];

  for (const [teamName, members] of teamsMap.entries()) {
    const leaderRegNo = members.find((m) => m.regNo)?.regNo || '';
    const fixedPassword = leaderRegNo ? `${leaderRegNo}.aic` : generatePassword(6);

    const { data: existingTeam } = await supabase
      .from('teams')
      .select('*')
      .eq('team_name', teamName)
      .maybeSingle();

    let teamRecord = existingTeam;
    if (teamRecord) {
      if (leaderRegNo && teamRecord.team_password !== fixedPassword) {
        const { data: updatedTeam, error: updErr } = await supabase
          .from('teams')
          .update({ team_password: fixedPassword })
          .eq('id', teamRecord.id)
          .select()
          .single();
        if (!updErr && updatedTeam) teamRecord = updatedTeam;
      }
    } else {
      const teamUsername = `PZ-T${String(teamSeq++).padStart(3, '0')}`;

      const { data: createdTeam, error: teamErr } = await supabase
        .from('teams')
        .insert({
          team_name: teamName,
          team_username: teamUsername,
          team_password: fixedPassword
        })
        .select()
        .single();

      if (teamErr) {
        console.error('Failed creating team "%s": %s', teamName, teamErr.message);
        continue;
      }
      teamRecord = createdTeam;
    }

    const memberCodes = [];
    const memberEmails = [];

    for (const m of members) {
      const { data: existingParticipant } = await supabase
        .from('participants')
        .select('id, participant_code')
        .eq('email', m.email)
        .maybeSingle();

      if (existingParticipant) {
        await supabase
          .from('participants')
          .update({ team_id: teamRecord.id, team_name: teamRecord.team_name })
          .eq('id', existingParticipant.id);

        memberCodes.push(existingParticipant.participant_code);
        memberEmails.push(m.email);
        continue;
      }

      const { data: seqCode, error: seqErr } = await supabase.rpc('next_participant_code');
      if (seqErr) throw seqErr;

      const { data: createdP, error: pErr } = await supabase
        .from('participants')
        .insert({
          participant_code: seqCode,
          full_name: m.fullName,
          email: m.email,
          phone: m.phone || null,
          team_id: teamRecord.id,
          team_name: teamRecord.team_name,
          status: 'active'
        })
        .select()
        .single();

      if (pErr) {
        console.error('Failed inserting participant %s: %s', m.email, pErr.message);
        continue;
      }

      await supabase
        .from('leaderboard')
        .upsert({ participant_id: createdP.id, total_points: 0, online_points: 0, offline_points: 0 });

      memberCodes.push(createdP.participant_code);
      memberEmails.push(m.email);
    }

    outputLines.push(
      [
        teamRecord.team_name,
        teamRecord.team_username,
        teamRecord.team_password,
        leaderRegNo,
        memberCodes.length,
        memberCodes.join(' | '),
        memberEmails.join(' | ')
      ]
        .map(escapeCsv)
        .join(',')
    );

    console.log(`✓ ${teamRecord.team_name} -> ${teamRecord.team_username} / ${teamRecord.team_password} (${memberCodes.join(', ')})`);
  }

  const outPath = path.resolve(process.cwd(), 'generated-team-credentials.csv');
  fs.writeFileSync(outPath, outputLines.join('\n'), 'utf8');
  console.log(`\nExported all team credentials to: ${outPath}`);
}

main().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
