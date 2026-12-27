/**
 * FILE GUIDE
 * Interactive administrative command for the first Teacher. Collects details and a masked
 * password, calls the bootstrap service, then disconnects. It is not a public HTTP
 * endpoint.
 */

import { input, password as passwordPrompt } from '@inquirer/prompts';
import { PrismaService } from '../prisma/prisma.service';
import { TeacherBootstrapService } from './teacher-bootstrap.service';

// Read input interactively, connect to PostgreSQL, run the bootstrap operation and close
// the connection.
async function main(): Promise<void> {
  // This command requires an interactive terminal.
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Run this command in an interactive terminal.');
  }
  // Collect the Teacher's details.
  const name = await input({
    message: 'Teacher name:',
    validate: (value) => value.trim().length > 0 || 'Name is required.',
  });
  const email = await input({
    message: 'Teacher email:',
    validate: (value) => {
      const normalized = value.trim().toLowerCase();
      return (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) ||
        'Enter a valid email address.');
    },
  });
  // Collect the password without displaying its characters.
  const password = await passwordPrompt({
    message: 'Password:',
    mask: '*',
    toggleMask: false,
    validate: (value) => value.length > 0 || 'Password is required.',
  });
  const confirmation = await passwordPrompt({
    message: 'Confirm password:',
    mask: '*',
    toggleMask: false,
    validate: (value) => value === password || 'Passwords do not match.',
  });
  if (password !== confirmation) {
    throw new Error('Passwords do not match.');
  }
  // Connect to Neon and run the bootstrap service.
  const prisma = new PrismaService();
  try {
    await prisma.$connect();
    const bootstrapService = new TeacherBootstrapService(prisma);
    await bootstrapService.bootstrap({
      name: name.trim(),
      email,
      password,
    });
    console.log('Initial Teacher created successfully.');
  }
  finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown error';
  console.error(`Bootstrap failed: ${message}`);
  process.exitCode = 1;
});
