/**
 * Script de nettoyage pour corriger une erreur d'import Doctolib.
 *
 * ATTENTION: Ce script supprime TOUS les patients et rendez-vous de la base de données.
 * Utilisez-le uniquement si vous avez fait une erreur d'import et que vous voulez
 * recommencer l'import depuis zéro.
 *
 * Usage:
 *   npm run cleanup-doctolib -- --yes
 *
 * Prérequis:
 *   - Fermez l'application avant d'exécuter ce script
 *   - La base de données ne doit pas être chiffrée, ou vous devez avoir le session lock désactivé
 *
 * Ce que ce script supprime:
 *   - Tous les patients
 *   - Tous les rendez-vous (billing_sessions)
 *   - Toutes les factures liées
 *   - Tous les devis liés
 *   - Les mappings calendrier
 *   - Les logs de rappels
 *
 * Ce que ce script préserve:
 *   - Les paramètres du praticien
 *   - La configuration email
 *   - Les règles de rappels
 *   - Les paramètres de sécurité
 */

import fs from 'node:fs';
import path from 'node:path';

import Database from 'better-sqlite3-multiple-ciphers';

import { DB_FILENAME } from '@practice-manager/shared';

import { getAllAppUserDataPathCandidates } from '../apps/desktop/src/main/adapters/persistence/user-data-locations';

interface CleanupResult {
  success: boolean;
  dbPath: string;
  deletedPatients: number;
  deletedAppointments: number;
  deletedInvoices: number;
  deletedQuotes: number;
  deletedCalendarMappings: number;
  deletedReminderLogs: number;
  error?: string;
}

function findDatabasePath(): string | null {
  const candidates = getAllAppUserDataPathCandidates();

  for (const root of candidates) {
    const dbPath = path.join(root, DB_FILENAME);
    if (fs.existsSync(dbPath)) {
      return dbPath;
    }
  }

  return null;
}

function isDatabaseEncrypted(dbPath: string): boolean {
  try {
    const fd = fs.openSync(dbPath, 'r');
    const header = Buffer.alloc(16);
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);

    const sqliteHeader = 'SQLite format 3\0';
    return !header.toString('utf8').startsWith(sqliteHeader);
  } catch {
    return false;
  }
}

function countRows(db: Database.Database, table: string): number {
  const result = db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get() as {
    count: number;
  };
  return result.count;
}

function runCleanup(dbPath: string, sqlCipherKey?: string): CleanupResult {
  const result: CleanupResult = {
    success: false,
    dbPath,
    deletedPatients: 0,
    deletedAppointments: 0,
    deletedInvoices: 0,
    deletedQuotes: 0,
    deletedCalendarMappings: 0,
    deletedReminderLogs: 0,
  };

  let db: Database.Database | null = null;

  try {
    db = new Database(dbPath);

    if (sqlCipherKey) {
      db.pragma("cipher='sqlcipher'");
      db.pragma('cipher_compatibility = 4');
      db.pragma(`key=${sqlCipherKey}`);
    }

    // Test database access
    try {
      db.prepare('SELECT 1').get();
    } catch (error) {
      const err = error as Error;
      if (err.message.includes('file is not a database')) {
        result.error =
          'La base de données est chiffrée. Veuillez utiliser l\'application pour effectuer le nettoyage.';
        return result;
      }
      throw error;
    }

    // Count records before deletion
    result.deletedPatients = countRows(db, 'patients');
    result.deletedAppointments = countRows(db, 'billing_sessions');
    result.deletedInvoices = countRows(db, 'invoices');
    result.deletedQuotes = countRows(db, 'quotes');

    try {
      result.deletedCalendarMappings = countRows(db, 'calendar_event_mappings');
    } catch {
      result.deletedCalendarMappings = 0;
    }

    try {
      result.deletedReminderLogs = countRows(db, 'reminder_delivery_log');
    } catch {
      result.deletedReminderLogs = 0;
    }

    console.log('\n📊 Données actuelles:');
    console.log(`   Patients: ${result.deletedPatients}`);
    console.log(`   Rendez-vous: ${result.deletedAppointments}`);
    console.log(`   Factures: ${result.deletedInvoices}`);
    console.log(`   Devis: ${result.deletedQuotes}`);
    console.log(`   Mappings calendrier: ${result.deletedCalendarMappings}`);
    console.log(`   Logs de rappels: ${result.deletedReminderLogs}`);

    // Start transaction
    db.exec('BEGIN TRANSACTION');

    try {
      // Delete in correct order to respect foreign key constraints

      // 1. Delete calendar event mappings
      db.prepare('DELETE FROM calendar_event_mappings').run();
      console.log('   ✓ Mappings calendrier supprimés');

      // 2. Delete reminder delivery logs
      db.prepare('DELETE FROM reminder_delivery_log').run();
      console.log('   ✓ Logs de rappels supprimés');

      // 3. Delete invoices
      db.prepare('DELETE FROM invoices').run();
      console.log('   ✓ Factures supprimées');

      // 4. Delete quotes
      db.prepare('DELETE FROM quotes').run();
      console.log('   ✓ Devis supprimés');

      // 5. Delete billing sessions
      db.prepare('DELETE FROM billing_sessions').run();
      console.log('   ✓ Rendez-vous supprimés');

      // 6. Delete patients
      db.prepare('DELETE FROM patients').run();
      console.log('   ✓ Patients supprimés');

      // Log the cleanup in audit log
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO audit_log (timestamp, action, entity_type, entity_id, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(now, 'delete', 'doctolib_cleanup', null, 'Script cleanup-doctolib-import.ts', now);

      db.exec('COMMIT');
      result.success = true;

      console.log('\n✅ Nettoyage terminé avec succès!');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  } catch (error) {
    const err = error as Error;
    result.error = err.message;
    console.error('\n❌ Erreur:', err.message);
  } finally {
    if (db) {
      db.close();
    }
  }

  return result;
}

function main(): void {
  console.log('='.repeat(60));
  console.log('  Script de nettoyage Doctolib Import');
  console.log('='.repeat(60));

  const argv = process.argv.slice(2);

  if (!argv.includes('--yes')) {
    console.log('\n⚠️  ATTENTION: Ce script supprime TOUS les patients et rendez-vous!');
    console.log('\nCe que ce script supprime:');
    console.log('   - Tous les patients');
    console.log('   - Tous les rendez-vous');
    console.log('   - Toutes les factures');
    console.log('   - Tous les devis');
    console.log('   - Les mappings calendrier');
    console.log('   - Les logs de rappels');
    console.log('\nCe que ce script préserve:');
    console.log('   - Les paramètres du praticien');
    console.log('   - La configuration email');
    console.log('   - Les règles de rappels');
    console.log('   - Les paramètres de sécurité');
    console.log('\n📝 Pour exécuter le nettoyage:');
    console.log('   1. Fermez l\'application');
    console.log('   2. Exécutez: npm run cleanup-doctolib -- --yes');
    console.log('\n💡 Si la base est chiffrée, utilisez plutôt l\'option');
    console.log('   "Nettoyage import Doctolib" dans l\'application.');
    process.exit(1);
  }

  // Find database
  const dbPath = findDatabasePath();

  if (!dbPath) {
    console.error('\n❌ Base de données non trouvée.');
    console.error('   Vérifiez que l\'application a été lancée au moins une fois.');
    process.exit(1);
  }

  console.log(`\n📁 Base de données trouvée: ${dbPath}`);

  // Check if encrypted
  const isEncrypted = isDatabaseEncrypted(dbPath);

  if (isEncrypted) {
    console.log('\n⚠️  La base de données est chiffrée.');
    console.log('   Ce script ne peut pas accéder aux bases chiffrées.');
    console.log('\n💡 Solutions:');
    console.log('   1. Utilisez l\'option "Nettoyage import Doctolib" dans l\'application');
    console.log('   2. Ou exécutez: npm run reset-app-data -- --yes');
    console.log('      (Attention: cela supprime TOUTES les données)');
    process.exit(1);
  }

  console.log('\n🔓 Base de données non chiffrée - accès direct possible');
  console.log('\n🗑️  Nettoyage en cours...');

  const result = runCleanup(dbPath);

  if (result.success) {
    console.log('\n📊 Résumé:');
    console.log(`   Patients supprimés: ${result.deletedPatients}`);
    console.log(`   Rendez-vous supprimés: ${result.deletedAppointments}`);
    console.log(`   Factures supprimées: ${result.deletedInvoices}`);
    console.log(`   Devis supprimés: ${result.deletedQuotes}`);
    console.log('\n✅ Vous pouvez maintenant réimporter vos données Doctolib.');
    console.log('   N\'oubliez pas d\'importer les PATIENTS en premier,');
    console.log('   puis les RENDEZ-VOUS ensuite.');
  } else {
    console.error('\n❌ Le nettoyage a échoué:', result.error);
    process.exit(1);
  }
}

main();
