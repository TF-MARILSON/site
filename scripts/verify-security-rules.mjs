import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const shopSrc = fs.readFileSync(path.join(root, 'src/data/shopItems.ts'), 'utf8');
const firebaseJson = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
const netlifyHeaders = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8');

let passed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`PASS: ${name}`);
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(`  ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}

// 1. Parse shop items from src/data/shopItems.ts and verify exact parity with firestore.rules
const itemMatches = [...shopSrc.matchAll(/\{\s*id:\s*'([^']+)'[^}]*?price:\s*(\d+)/g)];
const shopMap = new Map(itemMatches.map((m) => [m[1], Number(m[2])]));

const ruleShopBlock = rules.match(/function shopItemPrice\(itemId\)\s*\{[\s\S]*?return\s*\{([\s\S]*?)\}\.get\(itemId,\s*0\);/);
check('firestore.rules defines shopItemPrice() lookup map', () => {
  assert.ok(ruleShopBlock, 'Missing shopItemPrice() map in firestore.rules');
});

const ruleItemMatches = ruleShopBlock ? [...ruleShopBlock[1].matchAll(/'([^']+)':\s*(\d+)/g)] : [];
const ruleShopMap = new Map(ruleItemMatches.map((m) => [m[1], Number(m[2])]));

check(`All ${shopMap.size} shop items exist in firestore.rules with exact matching prices`, () => {
  assert.ok(shopMap.size > 0, 'No shop items parsed from src/data/shopItems.ts');
  assert.equal(ruleShopMap.size, shopMap.size, `Count mismatch: rules=${ruleShopMap.size}, catalog=${shopMap.size}`);
  for (const [id, price] of shopMap.entries()) {
    assert.equal(ruleShopMap.get(id), price, `Price mismatch for ${id}: rules=${ruleShopMap.get(id)}, catalog=${price}`);
  }
});

// 2. Verify streak rewards parity
const streakMatch = shopSrc.match(/export const STREAK_REWARDS\s*=\s*\[([^\]]+)\]/);
const streakValues = streakMatch ? streakMatch[1].split(',').map((s) => Number(s.trim())) : [];
check('Daily check-in streakReward() matches STREAK_REWARDS 1:1', () => {
  assert.equal(streakValues.length, 7, 'Expected 7 streak rewards');
  streakValues.forEach((val, idx) => {
    const day = idx + 1;
    assert.match(rules, new RegExp(`day == ${day}\\s*\\?\\s*${val}`), `Missing/mismatched reward for day ${day} (${val})`);
  });
});

// 3. Verify economy constants parity
const adPoints = Number(shopSrc.match(/export const AD_REWARD_POINTS\s*=\s*(\d+)/)?.[1]);
const adLimit = Number(shopSrc.match(/export const AD_DAILY_LIMIT\s*=\s*(\d+)/)?.[1]);
const top100Cost = Number(shopSrc.match(/export const TOP100_REQUEST_COST\s*=\s*(\d+)/)?.[1]);

check('Economy constants (ad reward, ad limit, Top 100 cost) match firestore.rules', () => {
  assert.match(rules, new RegExp(`incoming\\(\\)\\.points == existing\\(\\)\\.points \\+ ${adPoints}`));
  assert.match(rules, new RegExp(`existing\\(\\)\\.adRewardsCount < ${adLimit}`));
  assert.match(rules, new RegExp(`incoming\\(\\)\\.points == ${top100Cost}`));
});

// 4. Verify core authorization & role isolation invariants
check('Global default-deny catch-all rule is present', () => {
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

check('Admin, Uploader, and Moderator checks require verified email', () => {
  assert.match(rules, /function isAdmin\(\)\s*\{\s*return isVerifiedUser\(\)/);
  assert.match(rules, /function isUploader\(\)\s*\{\s*return isVerifiedUser\(\)/);
  assert.match(rules, /function isModerator\(\)\s*\{\s*return isVerifiedUser\(\)/);
});

check('Shop purchase enforces exact catalog price and rejects duplicate/reordered tricks', () => {
  assert.match(rules, /shopItemPrice\(incoming\(\)\.ownedItems\[incoming\(\)\.ownedItems\.size\(\) - 1\]\) > 0/);
  assert.match(rules, /incoming\(\)\.points == existing\(\)\.points - shopItemPrice\(/);
});

check('Daily check-in enforces sequential streak step and exact reward', () => {
  assert.match(rules, /incoming\(\)\.streakCount == \(\(existing\(\)\.streakCount % 7\) \+ 1\)/);
  assert.match(rules, /incoming\(\)\.points == existing\(\)\.points \+ streakReward\(incoming\(\)\.streakCount\)/);
});

check('Private friendships list is restricted to participants only', () => {
  assert.match(rules, /allow list: if isSignedIn\(\) && request\.auth\.uid in resource\.data\.users;/);
});

check('Private messages read/list allows only admin or accepted friend (not non-admin moderator)', () => {
  const msgSection = rules.match(/match \/messages\/\{messageId\}\s*\{([\s\S]*?)\n\s*\}/);
  assert.ok(msgSection, 'Missing messages match block');
  const getRule = msgSection[1].match(/allow get:[^;]+;/);
  const listRule = msgSection[1].match(/allow list:[^;]+;/);
  assert.ok(getRule && listRule, 'Missing get/list rule on messages');
  assert.match(getRule[0], /isAdmin\(\)\s*\|\|\s*isAcceptedFriend\(friendshipId\)/);
  assert.match(listRule[0], /isAdmin\(\)\s*\|\|\s*isAcceptedFriend\(friendshipId\)/);
  assert.doesNotMatch(getRule[0], /isModerator\(\)/);
  assert.doesNotMatch(listRule[0], /isModerator\(\)/);
});

check('Anime recommendation messages verify referenced anime exists', () => {
  assert.match(rules, /!\('animeId' in incoming\(\)\) \|\|\s*exists\(\/databases\/\$\(database\)\/documents\/animes\/\$\(incoming\(\)\.animeId\)\)/);
});

check('Reports block self-report and validate comment/message context membership', () => {
  assert.match(rules, /incoming\(\)\.targetUid != request\.auth\.uid/);
  assert.match(rules, /exists\(\/databases\/\$\(database\)\/documents\/animes\/\$\(incoming\(\)\.contextId\)\)/);
  assert.match(rules, /request\.auth\.uid in get\(\/databases\/\$\(database\)\/documents\/friendships\/\$\(incoming\(\)\.contextId\)\)\.data\.users/);
});

check('Monthly ranking enforces serverMonthKey() and atomic sync with user monthlyPoints', () => {
  assert.match(rules, /function serverMonthKey\(\)/);
  assert.match(rules, /function validMonthlyPointsUpdate\(delta\)/);
  assert.match(rules, /monthKey == serverMonthKey\(\)/);
  assert.match(rules, /incoming\(\)\.points == getAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(uid\)\)\.data\.monthlyPoints/);
  assert.match(rules, /isRankingVisible\(getAfter\(\/databases\/\$\(database\)\/documents\/users\/\$\(uid\)\)\.data\)/);
  assert.match(rules, /function validRankingIdentityForUser\(entry, userData\)/);
  assert.match(rules, /entry\.displayName == 'Usuário Anônimo'/);
  assert.match(rules, /entry\.publicCode == 'ANON'/);
});

check('Watched ranking enforces >=1200s (20m), unique anime doc, and exact +1 increment', () => {
  assert.match(rules, /data\.watchedSeconds >= 1200/);
  assert.match(rules, /incoming\(\)\.watchedSeconds >= 1200/);
  assert.match(rules, /!exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(uid\)\/watched\/\$\(incoming\(\)\.lastWatchedAnimeId\)\)/);
  assert.match(rules, /incoming\(\)\.watchedCount == \(\('watchedCount' in existing\(\) \? existing\(\)\.watchedCount : 0\) \+ 1\)/);
});

check('URL validation blocks whitespace and path traversal', () => {
  assert.match(rules, /val\.matches\('\^https\?:\/\/\[\^\\\\s\]\+\$'\)/);
  assert.match(rules, /!val\.matches\('\.\*\\\\\.\\\\\.\.\*'\)/);
});

// 5. Verify production HTTP security headers exist in firebase.json and public/_headers
check('Production security headers configured in firebase.json and public/_headers', () => {
  const headers = firebaseJson.hosting?.headers?.[0]?.headers ?? [];
  const headerKeys = new Set(headers.map((h) => h.key));
  for (const required of [
    'Strict-Transport-Security',
    'X-Content-Type-Options',
    'X-Frame-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Cross-Origin-Opener-Policy',
    'Content-Security-Policy',
  ]) {
    assert.ok(headerKeys.has(required), `Missing ${required} in firebase.json`);
    assert.ok(netlifyHeaders.includes(`${required}:`), `Missing ${required} in public/_headers`);
  }
});

// 6. Static scan of src/ for dangerous DOM / script execution sinks
function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

check('No unsafe DOM/script sinks exist in src/', () => {
  const forbidden = /\b(dangerouslySetInnerHTML|innerHTML|outerHTML|document\.write|eval|Function)\b|\bwindow\.open\s*\(/;
  const offenders = [];
  for (const file of walk(path.join(root, 'src'))) {
    const content = fs.readFileSync(file, 'utf8');
    if (forbidden.test(content)) {
      offenders.push(path.relative(root, file));
    }
  }
  assert.deepEqual(offenders, [], `Found unsafe sink in: ${offenders.join(', ')}`);
});

console.log(`\nSecurity verification completed: ${passed} checks passed.`);
