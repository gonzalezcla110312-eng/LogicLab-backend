import { jest, describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import crypto from 'node:crypto';

const usuarios = {
  obtenerTodos: jest.fn(),
  obtenerPorId: jest.fn(),
  obtenerPorEmail: jest.fn(),
  crear: jest.fn(),
  actualizar: jest.fn(),
  cambiarEstado: jest.fn(),
  eliminar: jest.fn(),
  verificarPassword: jest.fn(),
  actualizarPasswordPorId: jest.fn()
};

const roles = {
  obtenerTodos: jest.fn(),
  obtenerPorNombre: jest.fn()
};

const query = jest.fn();
const sign = jest.fn();
const sendMail = jest.fn();
const createTransport = jest.fn();
const validationResult = jest.fn();

jest.unstable_mockModule('jsonwebtoken', () => ({
  default: { sign }
}));

jest.unstable_mockModule('nodemailer', () => ({
  default: { createTransport }
}));

jest.unstable_mockModule('express-validator', () => ({
  validationResult
}));

jest.unstable_mockModule('../config/db.js', () => ({
  default: { query }
}));

jest.unstable_mockModule(
  '../services/users.service.js',
  () => usuarios
);

jest.unstable_mockModule(
  '../services/roles.service.js',
  () => roles
);

const controlador = await import(
  '../controllers/usuarios.controller.js'
);

const entornoOriginal = { ...process.env };

const usuario = {
  id: 1,
  nombre: 'Usuario',
  apellido: 'Prueba',
  email: 'usuario@example.com',
  password: 'hash-simulado',
  rol: 'administrador',
  activo: 1
};

let req;
let res;

beforeEach(() => {
  jest.resetAllMocks();

  process.env.JWT_SECRET = 'clave-exclusiva-de-pruebas';
  process.env.JWT_EXPIRE = '24h';
  process.env.SMTP_USER = 'prueba@example.com';
  process.env.SMTP_PASS = 'password-simulado';

  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  delete process.env.SMTP_SECURE;
  delete process.env.SMTP_FROM;

  req = {
    params: { id: '1' },
    body: {
      nombre: 'Usuario',
      apellido: 'Prueba',
      email: 'usuario@example.com',
      password: 'PasswordPrueba123',
      rol: 'administrador',
      tipo_documento_id: 1,
      codigo: '123456'
    }
  };

  res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis()
  };

  validationResult.mockReturnValue({
    isEmpty: () => true,
    array: () => []
  });

  usuarios.obtenerTodos.mockResolvedValue([usuario]);
  usuarios.obtenerPorId.mockResolvedValue(usuario);
  usuarios.obtenerPorEmail.mockResolvedValue(usuario);
  usuarios.crear.mockResolvedValue(usuario);
  usuarios.actualizar.mockResolvedValue(true);
  usuarios.cambiarEstado.mockResolvedValue(true);
  usuarios.eliminar.mockResolvedValue(true);
  usuarios.verificarPassword.mockResolvedValue(true);
  usuarios.actualizarPasswordPorId.mockResolvedValue(true);

  roles.obtenerTodos.mockResolvedValue([
    { id: 1, nombre: 'administrador' }
  ]);

  roles.obtenerPorNombre.mockResolvedValue({ id: 1 });

  sign.mockReturnValue('token-jwt-simulado');
  createTransport.mockReturnValue({ sendMail });
  sendMail.mockResolvedValue({ accepted: [usuario.email] });

  query.mockResolvedValue([[{ id: 1 }]]);
});

afterEach(() => {
  process.env = { ...entornoOriginal };
  jest.restoreAllMocks();
});

describe('MANGATA - Controlador de usuarios', () => {

  test('01 - Listar usuarios', async () => {
    await controlador.obtenerTodos(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: [usuario]
    });
  });

  test('02 - Consultar usuario por ID', async () => {
    await controlador.obtenerPorId(req, res);

    expect(usuarios.obtenerPorId).toHaveBeenCalledWith(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test.each([
    'obtenerPorId',
    'actualizar',
    'activar',
    'inactivar',
    'eliminar'
  ])('03 - Rechazar ID invalido: %s', async nombre => {
    req.params.id = 'invalido';

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'ID invalido'
    });
  });

  test.each([
    'obtenerPorId',
    'actualizar',
    'eliminar'
  ])('04 - Usuario inexistente: %s', async nombre => {
    usuarios.obtenerPorId.mockResolvedValue(null);

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test.each([
    'crear',
    'login',
    'solicitarRecuperacion',
    'verificarRecuperacion'
  ])('05 - Rechazar datos invalidos: %s', async nombre => {
    const errores = [{ msg: 'Dato invalido' }];

    validationResult.mockReturnValue({
      isEmpty: () => false,
      array: () => errores
    });

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      errores
    });
  });

  test('06 - Impedir correo duplicado', async () => {
    await controlador.crear(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(usuarios.crear).not.toHaveBeenCalled();
  });

  test('07 - Rechazar rol inexistente al crear', async () => {
    usuarios.obtenerPorEmail.mockResolvedValue(null);
    roles.obtenerPorNombre.mockResolvedValue(null);

    await controlador.crear(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(usuarios.crear).not.toHaveBeenCalled();
  });

  test('08 - Crear usuario correctamente', async () => {
    usuarios.obtenerPorEmail.mockResolvedValue(null);

    await controlador.crear(req, res);

    expect(res.status).toHaveBeenCalledWith(201);

    expect(usuarios.crear).toHaveBeenCalledWith({
      email: req.body.email,
      password: req.body.password,
      nombre: req.body.nombre,
      apellido: req.body.apellido,
      rol_id: 1,
      tipo_documento_id: 1
    });
  });

  test('09 - Actualizar usuario correctamente', async () => {
    await controlador.actualizar(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(usuarios.actualizar).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ rol_id: 1 })
    );
  });

  test('10 - Impedir actualizar con correo ocupado', async () => {
    req.body.email = 'ocupado@example.com';

    await controlador.actualizar(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(usuarios.actualizar).not.toHaveBeenCalled();
  });

  test('11 - Actualizar con correo disponible', async () => {
    req.body.email = 'nuevo@example.com';
    usuarios.obtenerPorEmail.mockResolvedValue(null);

    await controlador.actualizar(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('12 - Actualizar sin cambiar correo', async () => {
    delete req.body.email;

    await controlador.actualizar(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(usuarios.obtenerPorEmail).not.toHaveBeenCalled();
  });

  test('13 - Rechazar rol invalido al actualizar', async () => {
    roles.obtenerPorNombre.mockResolvedValue(null);

    await controlador.actualizar(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
  });

  test.each([
    ['activar', 1],
    ['inactivar', 0]
  ])('14 - Cambiar estado del usuario: %s',
    async (nombre, estado) => {

    await controlador[nombre](req, res);

    expect(usuarios.cambiarEstado)
      .toHaveBeenCalledWith(1, estado);

    expect(res.status).toHaveBeenCalledWith(200);
  });

  test.each(['activar', 'inactivar'])(
    '15 - Cambiar estado de usuario inexistente: %s',
    async nombre => {

    usuarios.cambiarEstado.mockResolvedValue(false);

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('16 - Eliminar usuario correctamente', async () => {
    await controlador.eliminar(req, res);

    expect(usuarios.eliminar).toHaveBeenCalledWith(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('17 - Eliminacion sin resultado', async () => {
    usuarios.eliminar.mockResolvedValue(false);

    await controlador.eliminar(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
  });

  test('18 - Manejar error de eliminacion', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});

    usuarios.eliminar.mockRejectedValue(
      new Error('Registros relacionados')
    );

    await controlador.eliminar(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  test('19 - Login exitoso y generacion JWT', async () => {
    await controlador.login(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(sign).toHaveBeenCalledWith(
      {
        id: usuario.id,
        email: usuario.email,
        rol: usuario.rol
      },
      'clave-exclusiva-de-pruebas',
      { expiresIn: '24h' }
    );

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      mensaje: 'Login exitoso',
      token: 'token-jwt-simulado',
      usuario: {
        id: usuario.id,
        email: usuario.email,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        rol: usuario.rol
      }
    });
  });

  test('20 - Login con configuracion JWT predeterminada', async () => {
    delete process.env.JWT_SECRET;
    delete process.env.JWT_EXPIRE;

    await controlador.login(req, res);

    expect(sign).toHaveBeenCalledWith(
      expect.any(Object),
      expect.any(String),
      { expiresIn: '24h' }
    );
  });

  test('21 - Login con usuario inexistente', async () => {
    usuarios.obtenerPorEmail.mockResolvedValue(null);

    await controlador.login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(sign).not.toHaveBeenCalled();
  });

  test('22 - Login con usuario inactivo', async () => {
    usuarios.obtenerPorEmail.mockResolvedValue({
      ...usuario,
      activo: 0
    });

    await controlador.login(req, res);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(sign).not.toHaveBeenCalled();
  });

  test('23 - Login con password incorrecta', async () => {
    usuarios.verificarPassword.mockResolvedValue(false);

    await controlador.login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(sign).not.toHaveBeenCalled();
  });

  test('24 - Listar roles', async () => {
    await controlador.listarRoles(req, res);

    expect(res.status).toHaveBeenCalledWith(200);

    expect(res.json).toHaveBeenCalledWith({
      exito: true,
      datos: [{ id: 1, nombre: 'administrador' }]
    });
  });

  test('25 - Solicitar recuperacion correctamente', async () => {
    req.body.email = ' USUARIO@EXAMPLE.COM ';

    await controlador.solicitarRecuperacion(req, res);

    expect(usuarios.obtenerPorEmail)
      .toHaveBeenCalledWith('usuario@example.com');

    expect(query).toHaveBeenCalledTimes(2);

    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO codigos_recuperacion'),
      [1, expect.stringMatching(/^[a-f0-9]{64}$/)]
    );

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: usuario.email,
        subject: 'Código de recuperación - MANGATA',
        text: expect.stringMatching(/\d{6}/)
      })
    );

    expect(res.status).toHaveBeenCalledWith(200);
  });

  test('26 - Utilizar configuracion SMTP personalizada', async () => {
    process.env.SMTP_HOST = 'smtp.example.com';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_SECURE = 'false';
    process.env.SMTP_FROM = 'soporte@example.com';

    await controlador.solicitarRecuperacion(req, res);

    expect(createTransport).toHaveBeenCalledWith({
      host: 'smtp.example.com',
      port: 587,
      secure: false,
      auth: {
        user: 'prueba@example.com',
        pass: 'password-simulado'
      }
    });

    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'soporte@example.com'
      })
    );
  });

  test.each([
    null,
    { ...usuario, activo: 0 },
    { ...usuario, rol: 'mesero' },
    { ...usuario, rol: undefined }
  ])('27 - Recuperacion no autorizada: %j', async dato => {
    usuarios.obtenerPorEmail.mockResolvedValue(dato);

    await controlador.solicitarRecuperacion(req, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(query).not.toHaveBeenCalled();
    expect(sendMail).not.toHaveBeenCalled();
  });

  test.each(['SMTP_USER', 'SMTP_PASS'])(
    '28 - Detectar configuracion SMTP incompleta: %s',
    async variable => {

    delete process.env[variable];

    await controlador.solicitarRecuperacion(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(sendMail).not.toHaveBeenCalled();
  });

  test('29 - Manejar error de envio de correo', async () => {
    sendMail.mockRejectedValue(new Error('Error SMTP'));

    await controlador.solicitarRecuperacion(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  test('30 - Restablecer password con codigo valido', async () => {
    req.body.codigo = ' 123456 ';

    const hash = crypto.createHash('sha256')
      .update('123456')
      .digest('hex');

    await controlador.verificarRecuperacion(req, res);

    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('expires_at >= NOW()'),
      [1, hash]
    );

    expect(usuarios.actualizarPasswordPorId)
      .toHaveBeenCalledWith(1, req.body.password);

    expect(query).toHaveBeenCalledTimes(2);
    expect(res.status).toHaveBeenCalledWith(200);
  });

  test.each([
    null,
    { ...usuario, activo: 0 },
    { ...usuario, rol: 'mesero' },
    { ...usuario, rol: undefined }
  ])('31 - Impedir restablecimiento no autorizado: %j',
    async dato => {

    usuarios.obtenerPorEmail.mockResolvedValue(dato);

    await controlador.verificarRecuperacion(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(query).not.toHaveBeenCalled();
    expect(usuarios.actualizarPasswordPorId)
      .not.toHaveBeenCalled();
  });

  test('32 - Rechazar codigo invalido o expirado', async () => {
    query.mockResolvedValue([[]]);

    await controlador.verificarRecuperacion(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(usuarios.actualizarPasswordPorId)
      .not.toHaveBeenCalled();
  });

  test('33 - Manejar error al restablecer password', async () => {
    query.mockRejectedValue(new Error('Error SQL'));

    await controlador.verificarRecuperacion(req, res);

    expect(res.status).toHaveBeenCalledWith(500);
  });

  test.each([
    ['obtenerTodos', usuarios.obtenerTodos],
    ['obtenerPorId', usuarios.obtenerPorId],
    ['crear', usuarios.obtenerPorEmail],
    ['actualizar', usuarios.obtenerPorId],
    ['activar', usuarios.cambiarEstado],
    ['inactivar', usuarios.cambiarEstado],
    ['login', usuarios.obtenerPorEmail],
    ['listarRoles', roles.obtenerTodos]
  ])('34 - Manejar error del servicio: %s',
    async (nombre, servicio) => {

    servicio.mockRejectedValue(new Error('Error simulado'));

    await controlador[nombre](req, res);

    expect(res.status).toHaveBeenCalledWith(500);

    expect(res.json).toHaveBeenCalledWith({
      exito: false,
      error: 'Error simulado'
    });
  });

});
