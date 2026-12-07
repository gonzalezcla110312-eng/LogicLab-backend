import { jest, describe, test, expect, beforeEach } from '@jest/globals';
import bcrypt from 'bcryptjs';

const query = jest.fn();

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

const {
  obtenerTodos,
  obtenerPorId,
  obtenerPorEmail,
  crear,
  actualizar,
  cambiarEstado,
  eliminar,
  verificarPassword,
  actualizarPasswordPorId
} = await import('../services/users.service.js');

beforeEach(() => {
  jest.resetAllMocks();
});

const usuario = {
  id: 1,
  nombre: 'Usuario',
  apellido: 'Prueba',
  email: 'prueba@example.com',
  rol: 'mesero'
};

const datos = {
  email: 'prueba@example.com',
  password: 'ClavePrueba123',
  nombre: 'Usuario',
  apellido: 'Prueba',
  rol_id: 2,
  tipo_documento_id: 1
};

const columnasRol = (id = 1, texto = 0) => {
  query
    .mockResolvedValueOnce([[{ total: id }]])
    .mockResolvedValueOnce([[{ total: texto }]]);
};

describe('MANGATA - Gestion de usuarios', () => {

  test('01 - Listar usuarios registrados', async () => {
    columnasRol();
    query.mockResolvedValueOnce([[usuario]]);

    expect(await obtenerTodos()).toEqual([usuario]);
  });

  test('02 - Listar usuarios sin registros', async () => {
    columnasRol();
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerTodos()).toEqual([]);
  });

  test('03 - Consultar usuario por ID', async () => {
    columnasRol();
    query.mockResolvedValueOnce([[usuario]]);

    expect(await obtenerPorId(1)).toEqual(usuario);
  });

  test('04 - Consultar usuario inexistente', async () => {
    columnasRol();
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerPorId(999)).toBeNull();
  });

  test('05 - Consultar usuario por correo', async () => {
    columnasRol();
    query.mockResolvedValueOnce([[usuario]]);

    expect(await obtenerPorEmail(usuario.email))
      .toEqual(usuario);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('WHERE u.email = ?'),
      [usuario.email]
    );
  });

  test('06 - Consultar correo inexistente', async () => {
    columnasRol();
    query.mockResolvedValueOnce([[]]);

    expect(await obtenerPorEmail('nadie@example.com'))
      .toBeNull();
  });

  test('07 - Consultar esquema con rol de texto', async () => {
    columnasRol(0, 1);
    query.mockResolvedValueOnce([[usuario]]);

    expect(await obtenerTodos()).toEqual([usuario]);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('u.rol,')
    );
  });

  test('08 - Utilizar rol mesero por defecto', async () => {
    columnasRol(0, 0);
    query.mockResolvedValueOnce([[usuario]]);

    expect(await obtenerTodos()).toEqual([usuario]);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining("'mesero' AS rol")
    );
  });

  test('09 - Crear usuario con password cifrada', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([{ insertId: 1 }]);

    columnasRol();
    query.mockResolvedValueOnce([[usuario]]);

    expect(await crear(datos)).toEqual(usuario);

    const parametros = query.mock.calls[1][1];
    const hash = parametros[1];

    expect(hash).not.toBe(datos.password);
    expect(await bcrypt.compare(datos.password, hash))
      .toBe(true);
  });

  test.each([
    [1, 'Administrador'],
    [2, 'Mesero'],
    [3, 'Cocinero']
  ])('10 - Crear usuario con rol %s en esquema anterior',
    async (rolId, rolNombre) => {

    query
      .mockResolvedValueOnce([[{ total: 0 }]])
      .mockResolvedValueOnce([{ insertId: 1 }]);

    columnasRol(0, 1);
    query.mockResolvedValueOnce([[usuario]]);

    await crear({ ...datos, rol_id: rolId });

    expect(query.mock.calls[1][1][4]).toBe(rolNombre);
  });

  test('11 - Actualizar usuario existente', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await actualizar(1, datos)).toBe(true);

    const parametros = query.mock.calls[1][1];
    expect(await bcrypt.compare(
      datos.password, parametros[5]
    )).toBe(true);
  });

  test('12 - Actualizar usuario inexistente', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await actualizar(999, {
      nombre: 'Usuario',
      apellido: 'Prueba',
      rol_id: 2
    })).toBe(false);
  });

  test.each([
    [1, 'Administrador'],
    [2, 'Mesero'],
    [3, 'Cocinero']
  ])('13 - Actualizar rol anterior %s',
    async (rolId, rolNombre) => {

    query
      .mockResolvedValueOnce([[{ total: 0 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await actualizar(1, {
      nombre: 'Usuario',
      apellido: 'Prueba',
      rol_id: rolId
    })).toBe(true);

    expect(query.mock.calls[1][1][2]).toBe(rolNombre);
  });

  test('14 - Activar usuario', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await cambiarEstado(1, true)).toBe(true);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('UPDATE usuarios'),
      [1, 1]
    );
  });

  test('15 - Desactivar usuario', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await cambiarEstado(1, false)).toBe(true);

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('UPDATE usuarios'),
      [0, 1]
    );
  });

  test('16 - Rechazar esquema sin columna activo', async () => {
    query.mockResolvedValueOnce([[{ total: 0 }]]);

    await expect(cambiarEstado(1, true))
      .rejects.toThrow('La columna activo no existe');
  });

  test('17 - Cambiar estado de usuario inexistente', async () => {
    query
      .mockResolvedValueOnce([[{ total: 1 }]])
      .mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await cambiarEstado(999, false)).toBe(false);
  });

  test('18 - Eliminar usuario existente', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await eliminar(1)).toBe(true);
  });

  test('19 - Eliminar usuario inexistente', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await eliminar(999)).toBe(false);
  });

  test('20 - Verificar password correcta', async () => {
    const hash = await bcrypt.hash('ClavePrueba123', 4);

    expect(await verificarPassword(
      'ClavePrueba123', hash
    )).toBe(true);
  });

  test('21 - Rechazar password incorrecta', async () => {
    const hash = await bcrypt.hash('ClavePrueba123', 4);

    expect(await verificarPassword(
      'ClaveIncorrecta', hash
    )).toBe(false);
  });

  test('22 - Actualizar password de forma segura', async () => {
    query.mockResolvedValueOnce([{ affectedRows: 1 }]);

    expect(await actualizarPasswordPorId(
      1, 'NuevaClave123'
    )).toBe(true);

    const hash = query.mock.calls[0][1][0];

    expect(hash).not.toBe('NuevaClave123');
    expect(await bcrypt.compare('NuevaClave123', hash))
      .toBe(true);
  });

  test('23 - Actualizar password de usuario inexistente',
    async () => {

    query.mockResolvedValueOnce([{ affectedRows: 0 }]);

    expect(await actualizarPasswordPorId(
      999, 'NuevaClave123'
    )).toBe(false);
  });

  test('24 - Manejar error de base de datos', async () => {
    query.mockRejectedValueOnce(new Error('Error SQL'));

    await expect(obtenerTodos())
      .rejects.toThrow('Error SQL');
  });

});
