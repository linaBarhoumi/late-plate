import { BadRequestException } from '@nestjs/common';
import { ListingsService } from './listings.service';
import { ListingsController } from './listings.controller';

describe('ListingsController coordinates', () => {
  let controller: ListingsController;
  let listingsService: { findAll: jest.Mock; findFlashDeals: jest.Mock };

  beforeEach(() => {
    listingsService = {
      findAll: jest.fn().mockResolvedValue([]),
      findFlashDeals: jest.fn().mockResolvedValue([]),
    };
    controller = new ListingsController(listingsService as never);
  });

  it('delegates Flash Deals to the independent listing query', async () => {
    await controller.findFlashDeals();

    expect(listingsService.findFlashDeals).toHaveBeenCalledTimes(1);
  });

  it('accepts valid coordinates and passes numeric values to the service', async () => {
    await controller.findAll('36.8065', '10.1815');

    expect(listingsService.findAll).toHaveBeenCalledWith(36.8065, 10.1815, {});
  });

  it('accepts coordinate range boundaries', async () => {
    await controller.findAll('-90', '-180');
    await controller.findAll('90', '180');

    expect(listingsService.findAll).toHaveBeenNthCalledWith(1, -90, -180, {});
    expect(listingsService.findAll).toHaveBeenNthCalledWith(2, 90, 180, {});
  });

  it.each(['-90.0001', '90.0001'])(
    'rejects latitude %s outside the valid range',
    async (lat) => {
      await expect(controller.findAll(lat, '0')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    },
  );

  it.each(['-180.0001', '180.0001'])(
    'rejects longitude %s outside the valid range',
    async (lng) => {
      await expect(controller.findAll('0', lng)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    },
  );

  it('rejects latitude supplied without longitude', async () => {
    await expect(controller.findAll('36.8')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects longitude supplied without latitude', async () => {
    await expect(controller.findAll(undefined, '10.1')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it.each(['north', 'NaN', 'Infinity', '-Infinity', '1e999'])(
    'rejects non-numeric or non-finite latitude %s',
    async (lat) => {
      await expect(controller.findAll(lat, '0')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    },
  );

  it('rejects empty coordinate values', async () => {
    await expect(controller.findAll('', '10')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(controller.findAll('36', '  ')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('rejects repeated coordinate query values instead of throwing a server error', async () => {
    await expect(
      controller.findAll(['36', '37'] as unknown as string, '10'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('passes undefined coordinates when neither is supplied', async () => {
    await controller.findAll();

    expect(listingsService.findAll).toHaveBeenCalledWith(undefined, undefined, {});
  });
});
