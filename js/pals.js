// What chests can contain. Each one is a security idea with a face, so even the
// prizes are something to remember. Ids are saved on the phone: keep them stable.
const common = [
  ['worm', '🐛', 'Worm', 'Spreads from machine to machine by itself. No click needed.'],
  ['virus', '🦠', 'Virus', 'Attaches to a file and needs someone to run it.'],
  ['trojan', '🐴', 'Trojan', 'Looks useful, hides something nasty inside.'],
  ['phish', '🎣', 'Phish', 'Bait by email. Check the sender and the link before you bite.'],
  ['smish', '📱', 'Smish', 'Phishing by text message.'],
  ['vish', '📞', 'Vish', 'Phishing by voice call.'],
  ['bug', '🐞', 'Bug', 'A flaw in code. Patch it before someone uses it.'],
  ['bot', '🤖', 'Bot', 'A hijacked device taking orders. Thousands make a botnet.'],
  ['snoop', '🕵️', 'On-Path Snoop', 'Sits between two sides, reading or changing their traffic.'],
  ['cookie', '🍪', 'Session Cookie', 'Keeps you logged in. Steal it and you may not need the password.'],
  ['salt', '🧂', 'Salt', 'Random data added before hashing, so equal passwords get different hashes.'],
  ['hash', '🥔', 'Hash Brown', 'Same input, same hash. You can’t run it backwards.'],
  ['firewall', '🧱', 'Firewall', 'Allows or blocks traffic by rule. Finish the list with deny all.'],
  ['tls', '🔒', 'TLS', 'Encrypts web traffic. HTTPS uses it on port 443.'],
];
const rare = [
  ['whale', '🐋', 'Whale', 'Whaling is phishing aimed at the big fish: executives.'],
  ['twin', '👯', 'Evil Twin', 'A fake Wi-Fi access point using a name you trust.'],
  ['bomb', '💣', 'Logic Bomb', 'Code that sits quietly until a date or event sets it off.'],
  ['honeypot', '🍯', 'Honeypot', 'A decoy system that exists to be attacked and watched.'],
  ['backdoor', '🚪', 'Backdoor', 'A hidden way in that skips the normal login.'],
  ['waterhole', '💧', 'Watering Hole', 'Attackers infect a site their targets already visit.'],
  ['rainbow', '🌈', 'Rainbow Table', 'Precomputed hashes for cracking passwords. Salting defeats it.'],
  ['sandbox', '🏖️', 'Sandbox', 'An isolated place to run something suspicious safely.'],
  ['canary', '🐤', 'Canary Token', 'A fake file or link that raises the alarm when touched.'],
  ['onion', '🧅', 'Defense in Depth', 'Layers of controls, so one failure isn’t the end.'],
];
const legendary = [
  ['zeroday', '👾', 'Zero-Day', 'A flaw attackers use before any patch exists.'],
  ['rootkit', '👻', 'Rootkit', 'Burrows deep into a system and hides that it’s there.'],
  ['ransom', '🏴‍☠️', 'Ransomware', 'Locks your data and demands payment. Tested offline backups beat it.'],
  ['apt', '🐉', 'APT', 'Advanced persistent threat: skilled, well funded and in no hurry.'],
  ['redteam', '🦊', 'Red Team', 'Friendly attackers who test your defenses.'],
  ['blueteam', '🦉', 'Blue Team', 'The defenders who watch, detect and respond.'],
];

export const PALS = Object.entries({ common, rare, legendary }).flatMap(([rarity, list]) =>
  list.map(([id, emoji, name, fact]) => ({ id, emoji, name, fact, rarity })));
