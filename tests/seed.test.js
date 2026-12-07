import { jest, describe, test, expect, beforeEach, afterEach } from '@jest/globals';

const connection = {
  query: jest.fn(),
  beginTransaction: jest.fn(),
  commit: jest.fn(),
  rollback: jest.fn(),
  release: jest.fn()
};

const getConnection = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { getConnection }
}));

const { runInitialSeedOnce } = await import(
  '../services/seed.service.js'
);

function configurarConsultas({
  ejecutado = false,
  esquemaNuevo = true,
  columnasVacias = false
} = {}) {

  connection.query.mockImplementation(async sql => {

    if (sql.includes('SELECT nombre FROM seed_control')) {
      return [ejecutado ? [{ nombre: 'initial_seed_v3' }] : []];
    }

    if (sql.includes('SELECT id, nombre FROM roles')) {
      return [[
        { id: 1, nombre: 'administrador' },
        { id: 2, nombre: 'mesero' },
        { id: 3, nombre: 'cocinero' }
      ]];
    }

    if (sql.includes('information_schema.columns')) {
      return [columnasVacias ? [] : [
        { cnt: esquemaNuevo ? 1 : 0 }
      ]];
    }

    return [{ affectedRows: 1 }];
  });
}

function consultas(texto) {
  return connection.query.mock.calls.filter(
    ([sql]) => sql.includes(texto)
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  getConnection.mockResolvedValue(connection);
  configurarConsultas();

  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('MANGATA - Inicializacion de datos', () => {

  test('01 - Ejecutar inicializacion correctamente', async () => {
    await runInitialSeedOnce();

    expect(connection.beginTransaction).toHaveBeenCalled();
    expect(connection.commit).toHaveBeenCalled();
    expect(connection.rollback).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('02 - Crear tabla de estados de pedidos', async () => {
    await runInitialSeedOnce();

    expect(consultas(
      'CREATE TABLE IF NOT EXISTS estados_pedidos'
    )).toHaveLength(1);
  });

  test('03 - Registrar los siete estados de pedidos', async () => {
    await runInitialSeedOnce();

    const estados = consultas('INSERT INTO estados_pedidos')
      .map(([, parametros]) => parametros[0]);

    expect(estados).toEqual([
      'PENDIENTE',
      'COCINANDO',
      'PARA_ENTREGA',
      'ENTREGADO',
      'PAGADO',
      'CERRADO',
      'CANCELADO'
    ]);
  });

  test('04 - Crear tabla de control de inicializacion', async () => {
    await runInitialSeedOnce();

    expect(consultas(
      'CREATE TABLE IF NOT EXISTS seed_control'
    )).toHaveLength(1);
  });

  test('05 - Evitar repetir inicializacion completa', async () => {
    configurarConsultas({ ejecutado: true });

    await runInitialSeedOnce();

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.commit).not.toHaveBeenCalled();
    expect(consultas('INSERT INTO usuarios')).toHaveLength(0);
    expect(consultas('INSERT INTO platillos')).toHaveLength(0);
    expect(connection.release).toHaveBeenCalled();
  });

  test('06 - Registrar cinco tipos de PQRSF', async () => {
    await runInitialSeedOnce();

    expect(consultas('INSERT INTO TipoPQRSF')).toHaveLength(5);
  });

  test('07 - Registrar tres roles', async () => {
    await runInitialSeedOnce();

    const roles = consultas('INSERT INTO roles')
      .map(([, parametros]) => parametros[0]);

    expect(roles).toEqual([
      'administrador',
      'mesero',
      'cocinero'
    ]);
  });

  test('08 - Registrar dos tipos de documento', async () => {
    await runInitialSeedOnce();

    expect(consultas(
      'INSERT IGNORE INTO tipo_documento'
    )).toHaveLength(2);
  });

  test('09 - Registrar cuatro categorias', async () => {
    await runInitialSeedOnce();

    expect(consultas('INSERT INTO categorias')).toHaveLength(4);
  });

  test('10 - Registrar cinco usuarios iniciales', async () => {
    await runInitialSeedOnce();

    const usuarios = consultas('INSERT INTO usuarios');

    expect(usuarios).toHaveLength(5);

    for (const [sql, parametros] of usuarios) {
      expect(sql).toContain('rol_id');
      expect(parametros[1]).toMatch(/^\$2[aby]\$/);
      expect([1, 2, 3]).toContain(parametros[4]);
    }
  });

  test('11 - Compatibilidad con esquema anterior', async () => {
    configurarConsultas({ esquemaNuevo: false });

    await runInitialSeedOnce();

    const usuarios = consultas('INSERT INTO usuarios');

    expect(usuarios).toHaveLength(5);

    for (const [sql, parametros] of usuarios) {
      expect(sql).not.toContain('rol_id');

      expect([
        'Administrador',
        'Mesero',
        'Cocinero'
      ]).toContain(parametros[4]);
    }

    expect(connection.commit).toHaveBeenCalled();
  });

  test('12 - Procesar consulta de columnas vacia', async () => {
    configurarConsultas({ columnasVacias: true });

    await runInitialSeedOnce();

    expect(consultas('INSERT INTO usuarios')).toHaveLength(5);
    expect(connection.commit).toHaveBeenCalled();
  });

  test('13 - Registrar veinte platillos iniciales', async () => {
    await runInitialSeedOnce();

    const platillos = consultas('INSERT INTO platillos');

    expect(platillos).toHaveLength(20);

    for (const [, parametros] of platillos) {
      expect(parametros[3]).toBeGreaterThan(0);
      expect([1, 2, 3, 4]).toContain(parametros[4]);
    }
  });

  test('14 - Registrar doce mesas libres', async () => {
    await runInitialSeedOnce();

    const mesas = consultas('INSERT INTO mesas');

    expect(mesas).toHaveLength(12);

    for (const [, parametros] of mesas) {
      expect(parametros[2]).toBe('LIBRE');
    }
  });

  test('15 - Registrar control de ejecucion', async () => {
    await runInitialSeedOnce();

    expect(connection.query).toHaveBeenCalledWith(
      'INSERT INTO seed_control (nombre) VALUES (?)',
      ['initial_seed_v3']
    );
  });

  test('16 - Revertir transaccion ante error SQL', async () => {
    connection.query.mockRejectedValueOnce(
      new Error('Error SQL simulado')
    );

    await expect(runInitialSeedOnce())
      .rejects.toThrow('Error SQL simulado');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.commit).not.toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('17 - Manejar error al confirmar transaccion', async () => {
    connection.commit.mockRejectedValueOnce(
      new Error('Error de confirmacion')
    );

    await expect(runInitialSeedOnce())
      .rejects.toThrow('Error de confirmacion');

    expect(connection.rollback).toHaveBeenCalled();
    expect(connection.release).toHaveBeenCalled();
  });

  test('18 - Manejar conexion no disponible', async () => {
    getConnection.mockRejectedValueOnce(
      new Error('Conexion no disponible')
    );

    await expect(runInitialSeedOnce())
      .rejects.toThrow('Conexion no disponible');

    expect(connection.beginTransaction).not.toHaveBeenCalled();
  });

});
