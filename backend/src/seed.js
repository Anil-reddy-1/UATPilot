const path = require('path');
// Load environment variables from root .env file
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = require('./config/db');
const { initializeFirebase, getAuth } = require('./config/firebase');
const userModel = require('./models/userModel');

const USERS_TO_SEED = [
  {
    email: 'admin@uatpilot.app',
    password: 'UatPilotAdmin2026!',
    displayName: 'UAT Admin',
    role: 'admin',
  },
  {
    email: 'pm_ba@uatpilot.app',
    password: 'UatPilotPmBa2026!',
    displayName: 'UAT Project Manager',
    role: 'pm_ba',
  },
  {
    email: 'business_owner@uatpilot.app',
    password: 'UatPilotOwner2026!',
    displayName: 'UAT Business Owner',
    role: 'business_owner',
  },
  {
    email: 'business_user@uatpilot.app',
    password: 'UatPilotUser2026!',
    displayName: 'UAT Business User',
    role: 'business_user',
  },
];

async function seed() {
  console.log('Starting UATPilot user seeding...');

  // Initialize Firebase Admin
  const firebaseApp = initializeFirebase();
  if (!firebaseApp) {
    console.error('Firebase Admin SDK could not be initialized. Please check your .env credentials.');
    process.exit(1);
  }
  const auth = getAuth();

  for (const user of USERS_TO_SEED) {
    const { email, password, displayName, role } = user;
    console.log(`\nProcessing user: ${email} (${role})`);

    let firebaseUser;
    try {
      // 1. Firebase Auth Create or Update
      try {
        firebaseUser = await auth.getUserByEmail(email);
        console.log(`- User exists in Firebase Auth. Updating profile/password...`);
        await auth.updateUser(firebaseUser.uid, {
          displayName,
          emailVerified: true,
          password,
        });
      } catch (authErr) {
        if (authErr.code === 'auth/user-not-found') {
          console.log(`- User not found. Creating in Firebase Auth...`);
          firebaseUser = await auth.createUser({
            email,
            password,
            displayName,
            emailVerified: true,
          });
        } else {
          throw authErr;
        }
      }

      // 2. Set Custom User Claims in Firebase Auth
      console.log(`- Setting Firebase Auth custom claims: { role: "${role}" }`);
      await auth.setCustomUserClaims(firebaseUser.uid, { role });

      // 3. PostgreSQL Database Upsert
      console.log(`- Upserting user in Postgres database...`);
      const dbUser = await userModel.upsertFirebaseUser({
        firebaseUid: firebaseUser.uid,
        email: firebaseUser.email,
        displayName: firebaseUser.displayName,
        role,
      });

      // Explicitly enforce/update the role and display_name in PG database
      await pool.query(
        'UPDATE users SET role = $1, display_name = $2 WHERE firebase_uid = $3',
        [role, displayName, firebaseUser.uid]
      );
      console.log(`- Successfully seeded: ${dbUser.displayName} [${dbUser.email}] with ID ${dbUser.id}`);

    } catch (err) {
      console.error(`- Error seeding user ${email}:`, err);
    }
  }

  console.log('\nUser seeding completed.');
  await pool.end();
  process.exit(0);
}

seed();
