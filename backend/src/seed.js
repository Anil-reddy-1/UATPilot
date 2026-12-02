const path = require('path');
const crypto = require('crypto');
// Load environment variables: backend/.env first, then the repo-root .env.
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });

const pool = require('./config/db');
const { initializeFirebase, getAuth } = require('./config/firebase');
const userModel = require('./models/userModel');

/*
 * Passwords never live in this file. Each comes from an environment variable:
 *   SEED_ADMIN_PASSWORD, SEED_PM_BA_PASSWORD,
 *   SEED_BUSINESS_OWNER_PASSWORD, SEED_BUSINESS_USER_PASSWORD
 * When one is unset, an existing account keeps its current password and a new
 * account gets a random one, printed once below.
 */
const USERS_TO_SEED = [
  {
    email: 'admin@uatpilot.app',
    passwordEnv: 'SEED_ADMIN_PASSWORD',
    displayName: 'UAT Admin',
    role: 'admin',
  },
  {
    email: 'pm_ba@uatpilot.app',
    passwordEnv: 'SEED_PM_BA_PASSWORD',
    displayName: 'UAT Project Manager',
    role: 'pm_ba',
  },
  {
    email: 'business_owner@uatpilot.app',
    passwordEnv: 'SEED_BUSINESS_OWNER_PASSWORD',
    displayName: 'UAT Business Owner',
    role: 'business_owner',
  },
  {
    email: 'business_user@uatpilot.app',
    passwordEnv: 'SEED_BUSINESS_USER_PASSWORD',
    displayName: 'UAT Business User',
    role: 'business_user',
  },
];

const MIN_PASSWORD_LENGTH = 10;

function passwordFromEnv(name) {
  const value = process.env[name];
  if (!value) return null;
  if (value.length < MIN_PASSWORD_LENGTH) {
    console.error(`${name} must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    process.exit(1);
  }
  return value;
}

function randomPassword() {
  return `${crypto.randomBytes(12).toString('base64url')}!9`;
}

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
    const { email, passwordEnv, displayName, role } = user;
    const password = passwordFromEnv(passwordEnv);
    console.log(`\nProcessing user: ${email} (${role})`);

    let firebaseUser;
    try {
      // 1. Firebase Auth Create or Update
      try {
        firebaseUser = await auth.getUserByEmail(email);
        console.log(
          password
            ? `- User exists in Firebase Auth. Updating profile and password from ${passwordEnv}...`
            : `- User exists in Firebase Auth. Updating profile; password unchanged (${passwordEnv} not set).`
        );
        await auth.updateUser(firebaseUser.uid, {
          displayName,
          emailVerified: true,
          ...(password ? { password } : {}),
        });
      } catch (authErr) {
        if (authErr.code === 'auth/user-not-found') {
          const initialPassword = password || randomPassword();
          console.log(`- User not found. Creating in Firebase Auth...`);
          firebaseUser = await auth.createUser({
            email,
            password: initialPassword,
            displayName,
            emailVerified: true,
          });
          if (!password) {
            console.log(`- ${passwordEnv} not set. Generated password (shown once): ${initialPassword}`);
          }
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
