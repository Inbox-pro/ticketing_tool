const vi = jest;
import { Test, TestingModule } from '@nestjs/testing';
import { SettingsController } from './settings.controller.js';
import { SettingsService } from './settings.service.js';
import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';

describe('SettingsController', () => {
  let controller: SettingsController;
  let settingsService: {
    getSettings: jest.Mock;
    updateSettings: jest.Mock;
    resetSettings: jest.Mock;
  };

  beforeEach(async () => {
    settingsService = {
      getSettings: vi.fn(),
      updateSettings: vi.fn(),
      resetSettings: vi.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [{ provide: SettingsService, useValue: settingsService }],
    }).compile();

    controller = module.get<SettingsController>(SettingsController);
    vi.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should get, update, and reset workspace settings', async () => {
    settingsService.getSettings.mockResolvedValue({ id: 'global', siteName: 'Inbox' });
    expect(await controller.getSettings()).toEqual({ id: 'global', siteName: 'Inbox' });

    settingsService.updateSettings.mockResolvedValue({ id: 'global', siteName: 'Inbox Pro' });
    expect(await controller.updateSettings({ appName: 'Inbox Pro' }, { role: UserRole.Admin })).toEqual({
      id: 'global',
      siteName: 'Inbox Pro',
    });

    settingsService.resetSettings.mockResolvedValue({ id: 'global', siteName: 'Inbox' });
    expect(await controller.resetSettings({ role: UserRole.Admin })).toEqual({ id: 'global', siteName: 'Inbox' });
    expect(settingsService.resetSettings).toHaveBeenCalledWith({ preserveRolePageAccess: false });
  });

  it('lets a Project Manager reset general settings while protecting page permissions', async () => {
    const manager = { role: UserRole.Project_Manager };
    await expect(controller.updateSettings({ rolePageAccess: { admin: ['Project Manager'] } }, manager))
      .rejects.toThrow(ForbiddenException);
    expect(settingsService.updateSettings).not.toHaveBeenCalled();

    await controller.updateSettings({ appName: 'Workspace' }, manager);
    expect(settingsService.updateSettings).toHaveBeenCalledWith({ appName: 'Workspace' });
    await controller.resetSettings(manager);
    expect(settingsService.resetSettings).toHaveBeenCalledWith({ preserveRolePageAccess: true });
  });
});
