/**
 * TEST GUIDE
 * Automated tests for teacher bootstrap. Covered suites: TeacherBootstrapService; initial
 * Teacher protection. Arrange inputs/mocks, execute the behavior and assert the expected
 * result. These tests document the existing contract; they do not change the application.
 */

import argon2 from 'argon2';
import type { PrismaService } from '../prisma/prisma.service';
import { TeacherBootstrapService } from './teacher-bootstrap.service';

describe('TeacherBootstrapService', () => {
  describe('initial Teacher protection', () => {
    it('should create the initial Teacher when none exists', async () => {
      // Arrange
      const findFirst = jest.fn().mockResolvedValue(null);
      const create = jest.fn().mockResolvedValue({
        id: 'teacher-456',
        email: 'admin@example.com',
        globalRole: 'TEACHER',
        status: 'ACTIVE',
      });
      const queryRaw = jest.fn().mockResolvedValue([]);
      const transaction = {
        $queryRaw: queryRaw,
        user: {
          findFirst,
          create,
        },
      };
      const prisma = {
        $transaction: jest.fn(async (callback) => callback(transaction)),
      } as unknown as PrismaService;
      const service = new TeacherBootstrapService(prisma);
      const password = 'TemporaryTestPassword123';
      // Act
      await service.bootstrap({
        name: 'Initial Administrator',
        email: 'ADMIN@EXAMPLE.COM ',
        password,
      });
      // Assert: verify the created Teacher's details.
      expect(create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          name: 'Initial Administrator',
          email: 'admin@example.com',
          globalRole: 'TEACHER',
          status: 'ACTIVE',
          passwordHash: expect.stringMatching(/^\$argon2id\$/),
        }),
      });
      // Verify that the password is stored as a hash.
      const createData = create.mock.calls[0][0].data;
      expect(createData.passwordHash).not.toBe(password);
      await expect(argon2.verify(createData.passwordHash, password)).resolves.toBe(true);
      // Verify that the advisory lock is acquired before checking for a Teacher.
      expect(queryRaw).toHaveBeenCalled();
      expect(queryRaw.mock.invocationCallOrder[0]).toBeLessThan(findFirst.mock.invocationCallOrder[0]);
    });
    it('should refuse bootstrap when a Teacher already exists', async () => {
      // Arrange
      const existingTeacher = {
        id: 'teacher-123',
        email: 'admin@example.com',
        globalRole: 'TEACHER',
        status: 'ACTIVE',
      };
      const findFirst = jest.fn().mockResolvedValue(existingTeacher);
      const create = jest.fn();
      const transaction = {
        $queryRaw: jest.fn().mockResolvedValue([]),
        user: {
          findFirst,
          create,
        },
      };
      const prisma = {
        $transaction: jest.fn(async (callback) => callback(transaction)),
      } as unknown as PrismaService;
      const service = new TeacherBootstrapService(prisma);
      // Act and Assert
      await expect(service.bootstrap({
        name: 'Initial Administrator',
        email: 'admin@example.com',
        password: 'TemporaryTestPassword123',
      })).rejects.toThrow('An initial Teacher already exists');
      expect(findFirst).toHaveBeenCalledWith({
        where: { globalRole: 'TEACHER' },
      });
      expect(create).not.toHaveBeenCalled();
    });
  });
});
