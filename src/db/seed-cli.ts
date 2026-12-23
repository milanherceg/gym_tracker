import 'dotenv/config';
import { ensureUserSeeded } from '@/lib/seed-user';

async function main() {
  const userId = process.env.SEED_USER_ID || process.argv[2];
  if (!userId) {
    console.error('Nedostaje SEED_USER_ID env varijabla ili UUID argument: npm run db:seed -- <user-uuid>');
    process.exit(1);
  }

  const result = await ensureUserSeeded(userId);
  console.log(
    result.seeded
      ? `Uspješno dodano 25 vježbi i 4 predloška za korisnika ${userId}.`
      : `Korisnik ${userId} već ima vježbe u bazi (preskočeno).`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('Greška pri seedanju baze:', err);
  process.exit(1);
});
