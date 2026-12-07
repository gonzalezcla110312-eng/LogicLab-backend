import { jest, describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import path from 'node:path';

const existsSync = jest.fn();
const mkdirSync = jest.fn();
const diskStorage = jest.fn(config => config);
const multer = jest.fn(config => config);

multer.diskStorage = diskStorage;

jest.unstable_mockModule('node:fs', () => ({
  default: { existsSync, mkdirSync }
}));

jest.unstable_mockModule('multer', () => ({
  default: multer
}));

let config;

beforeEach(async () => {
  jest.resetModules();
  jest.clearAllMocks();

  existsSync.mockReturnValue(true);

  const modulo = await import('../middleware/upload.js');
  config = modulo.uploadPlatilloImage;
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('MANGATA - Carga de imagenes', () => {

  test('01 - Configurar directorio de imagenes', () => {
    expect(existsSync).toHaveBeenCalledWith(
      path.resolve('uploads', 'platillos')
    );
  });

  test('02 - Crear directorio cuando no existe', async () => {
    jest.resetModules();
    existsSync.mockReturnValue(false);

    await import('../middleware/upload.js');

    expect(mkdirSync).toHaveBeenCalledWith(
      path.resolve('uploads', 'platillos'),
      { recursive: true }
    );
  });

  test('03 - Conservar directorio existente', () => {
    expect(mkdirSync).not.toHaveBeenCalled();
  });

  test('04 - Establecer destino de almacenamiento', () => {
    const cb = jest.fn();

    config.storage.destination({}, {}, cb);

    expect(cb).toHaveBeenCalledWith(
      null,
      path.resolve('uploads', 'platillos')
    );
  });

  test('05 - Normalizar nombre de imagen', () => {
    jest.spyOn(Date, 'now').mockReturnValue(123456789);

    const cb = jest.fn();

    config.storage.filename(
      {},
      { originalname: 'Perro Caliente.jpg' },
      cb
    );

    expect(cb).toHaveBeenCalledWith(
      null,
      '123456789-perro-caliente.jpg'
    );
  });

  test('06 - Conservar extension PNG', () => {
    jest.spyOn(Date, 'now').mockReturnValue(123456789);

    const cb = jest.fn();

    config.storage.filename(
      {},
      { originalname: 'Jugo Natural.PNG' },
      cb
    );

    expect(cb).toHaveBeenCalledWith(
      null,
      '123456789-jugo-natural.PNG'
    );
  });

  test.each([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif'
  ])('07 - Aceptar formato de imagen: %s', mimetype => {
    const cb = jest.fn();

    config.fileFilter({}, { mimetype }, cb);

    expect(cb).toHaveBeenCalledWith(null, true);
  });

  test.each([
    'application/pdf',
    'application/javascript',
    'application/x-msdownload',
    'text/plain',
    'video/mp4'
  ])('08 - Rechazar archivo no permitido: %s', mimetype => {
    const cb = jest.fn();

    config.fileFilter({}, { mimetype }, cb);

    expect(cb).toHaveBeenCalledWith(expect.any(Error));

    expect(cb.mock.calls[0][0].message)
      .toBe('Solo se permiten imágenes');
  });

  test('09 - Configurar limite maximo de 5 MB', () => {
    expect(config.limits.fileSize).toBe(5242880);
  });

});
