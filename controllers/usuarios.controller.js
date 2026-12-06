import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { validationResult } from 'express-validator';
import * as usuariosService from '../services/users.service.js';
import * as rolesService from '../services/roles.service.js';
import pool from '../config/db.js';

export const obtenerTodos = async (_req, res) => {
  try {
    const usuarios = await usuariosService.obtenerTodos();
    res.status(200).json({ exito: true, datos: usuarios });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};

export const obtenerPorId = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ exito: false, error: 'ID invalido' });
    }

    const usuario = await usuariosService.obtenerPorId(id);
    if (!usuario) {
      return res.status(404).json({ exito: false, error: 'Usuario no encontrado' });
    }

    res.status(200).json({ exito: true, datos: usuario });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};

export const crear = async (req, res) => {
  try {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ exito: false, errores: errores.array() });
    }

    const { email, password, nombre, apellido, rol, tipo_documento_id } = req.body;

    const existente = await usuariosService.obtenerPorEmail(email);
    if (existente) {
      return res.status(400).json({ exito: false, error: 'El email ya esta registrado' });
    }

    const rolDb = await rolesService.obtenerPorNombre(rol);
    if (!rolDb) {
      return res.status(400).json({ exito: false, error: 'Rol no valido' });
    }

    const usuario = await usuariosService.crear({
      email,
      password,
      nombre,
      apellido,
      rol_id: rolDb.id,
      tipo_documento_id
    });

    res.status(201).json({ exito: true, mensaje: 'Usuario registrado', datos: usuario });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};

export const actualizar = async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { nombre, apellido, rol, tipo_documento_id, email, password } = req.body;

    if (!id) {
      return res.status(400).json({ exito: false, error: 'ID invalido' });
    }

    const existe = await usuariosService.obtenerPorId(id);
    if (!existe) {
      return res.status(404).json({ exito: false, error: 'Usuario no encontrado' });
    }

    if (email && email !== existe.email) {
      const emailEnUso = await usuariosService.obtenerPorEmail(email);
      if (emailEnUso) {
        return res.status(400).json({ exito: false, error: 'El email ya está en uso por otro usuario' });
      }
    }

    const rolDb = await rolesService.obtenerPorNombre(rol);
    if (!rolDb) {
      return res.status(400).json({ exito: false, error: 'Rol no valido' });
    }

    await usuariosService.actualizar(id, {
      nombre,
      apellido,
      rol_id: rolDb.id,
      tipo_documento_id,
      email,
      password
    });

    const actualizado = await usuariosService.obtenerPorId(id);
    res.status(200).json({ exito: true, mensaje: 'Usuario actualizado', datos: actualizado });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};

export const activar = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ exito: false, error: 'ID invalido' });
    }

    const actualizado = await usuariosService.cambiarEstado(id, 1);
    if (!actualizado) {
      return res.status(404).json({ exito: false, error: 'Usuario no encontrado' });
    }

    res.status(200).json({ exito: true, mensaje: 'Usuario activado' });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};

export const inactivar = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!id) {
      return res.status(400).json({ exito: false, error: 'ID invalido' });
    }

    const actualizado = await usuariosService.cambiarEstado(id, 0);
    if (!actualizado) {
      return res.status(404).json({ exito: false, error: 'Usuario no encontrado' });
    }

    res.status(200).json({ exito: true, mensaje: 'Usuario inactivado' });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};
export const eliminar = async (req, res) => {
  try {
    const id = Number(req.params.id);

    if (!id) {
      return res.status(400).json({
        exito: false,
        error: 'ID invalido'
      });
    }

    const existe = await usuariosService.obtenerPorId(id);

    if (!existe) {
      return res.status(404).json({
        exito: false,
        error: 'Usuario no encontrado'
      });
    }

    const eliminado = await usuariosService.eliminar(id);

    if (!eliminado) {
      return res.status(404).json({
        exito: false,
        error: 'No se pudo eliminar el usuario'
      });
    }

    res.status(200).json({
      exito: true,
      mensaje: 'Usuario eliminado correctamente'
    });
  } catch (error) {
    console.error('Error al eliminar usuario:', error);

    res.status(500).json({
      exito: false,
      error: 'No se pudo eliminar el usuario. Puede tener registros relacionados en el sistema.'
    });
  }
};
export const login = async (req, res) => {
  try {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ exito: false, errores: errores.array() });
    }

    const { email, password } = req.body;
    const usuario = await usuariosService.obtenerPorEmail(email);

    if (!usuario) {
      return res.status(401).json({ exito: false, error: 'Email o contrasena incorrectos' });
    }

    if (usuario.activo === 0) {
      return res.status(403).json({ exito: false, error: 'El usuario se encuentra inactivo' });
    }

    const passwordValida = await usuariosService.verificarPassword(password, usuario.password);
    if (!passwordValida) {
      return res.status(401).json({ exito: false, error: 'Email o contrasena incorrectos' });
    }

    const token = jwt.sign(
      {
        id: usuario.id,
        email: usuario.email,
        rol: usuario.rol
      },
      process.env.JWT_SECRET || 'clave_secreta',
      { expiresIn: process.env.JWT_EXPIRE || '24h' }
    );

    res.status(200).json({
      exito: true,
      mensaje: 'Login exitoso',
      token,
      usuario: {
        id: usuario.id,
        email: usuario.email,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        rol: usuario.rol
      }
    });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};

const hashRecoveryCode = (code) =>
  crypto.createHash('sha256').update(code).digest('hex');

export const solicitarRecuperacion = async (req, res) => {
  try {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ exito: false, errores: errores.array() });
    }

    const email = req.body.email.trim().toLowerCase();
    const usuario = await usuariosService.obtenerPorEmail(email);

    if (usuario && usuario.activo !== 0 && usuario.rol?.toLowerCase() === 'administrador') {
      const code = String(crypto.randomInt(100000, 1000000));
      const codeHash = hashRecoveryCode(code);

      await pool.query(
        'UPDATE codigos_recuperacion SET used_at = NOW() WHERE usuario_id = ? AND used_at IS NULL',
        [usuario.id]
      );
      await pool.query(
        'INSERT INTO codigos_recuperacion (usuario_id, code_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE))',
        [usuario.id, codeHash]
      );

      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: Number(process.env.SMTP_PORT) || 465,
        secure: String(process.env.SMTP_SECURE ?? 'true') === 'true',
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        }
      });

      if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        throw new Error('Falta configurar SMTP_USER y SMTP_PASS en el servidor');
      }

      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: usuario.email,
        subject: 'Código de recuperación - MANGATA',
        text: `Tu código de recuperación es ${code}. Expira en 10 minutos.`,
        html: `
          <div style="font-family:Arial,sans-serif;background:#f5f5f5;padding:24px">
            <div style="max-width:480px;margin:auto;background:white;padding:24px;border-radius:12px">
              <h2 style="color:#7f2419">Recuperación de contraseña</h2>
              <p>Usa este código para restablecer tu contraseña:</p>
              <p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#7f2419">${code}</p>
              <p>El código expira en 10 minutos.</p>
            </div>
          </div>
        `
      });
    }

    res.status(200).json({
      exito: true,
      mensaje: 'Si el correo pertenece a un administrador activo, recibirás un código de verificación.'
    });
  } catch (error) {
    res.status(500).json({ exito: false, error: 'No se pudo enviar el código de recuperación' });
  }
};

export const verificarRecuperacion = async (req, res) => {
  try {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ exito: false, errores: errores.array() });
    }

    const email = req.body.email.trim().toLowerCase();
    const codigo = String(req.body.codigo).trim();
    const nuevaPassword = req.body.password;
    const usuario = await usuariosService.obtenerPorEmail(email);

    if (!usuario || usuario.activo === 0 || usuario.rol?.toLowerCase() !== 'administrador') {
      return res.status(400).json({ exito: false, error: 'Código inválido o expirado' });
    }

    const codeHash = hashRecoveryCode(codigo);
    const [filas] = await pool.query(
      `SELECT id
       FROM codigos_recuperacion
       WHERE usuario_id = ?
         AND code_hash = ?
         AND used_at IS NULL
         AND expires_at >= NOW()
       ORDER BY id DESC
       LIMIT 1`,
      [usuario.id, codeHash]
    );

    if (!filas[0]) {
      return res.status(400).json({ exito: false, error: 'Código inválido o expirado' });
    }

    await usuariosService.actualizarPasswordPorId(usuario.id, nuevaPassword);
    await pool.query(
      'UPDATE codigos_recuperacion SET used_at = NOW() WHERE usuario_id = ?',
      [usuario.id]
    );

    res.status(200).json({
      exito: true,
      mensaje: 'Contraseña restablecida correctamente'
    });
  } catch (error) {
    res.status(500).json({ exito: false, error: 'No se pudo restablecer la contraseña' });
  }
};

export const listarRoles = async (_req, res) => {
  try {
    const roles = await rolesService.obtenerTodos();
    res.status(200).json({ exito: true, datos: roles });
  } catch (error) {
    res.status(500).json({ exito: false, error: error.message });
  }
};
