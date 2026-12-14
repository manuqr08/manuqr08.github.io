// Validación de formularios: solicitudes de reserva (rutas de pago),
// inscripciones gratuitas en jornadas ambientales y propuestas de colaboración.
// Se usa en el navegador y debe repetirse en el servidor que reciba los datos:
// `const { validarSolicitud, validarInscripcion, validarPropuesta } = require("./reservas-validacion.v2.js")`.
// El servidor además debe comprobar la fecha, las plazas y los duplicados contra sus propios datos.
(function (raiz) {
  "use strict";

  var LIMITES = { nombre: 120, email: 254, telefono: 25, comentarios: 1000, entidad: 160, adicional: 300 };

  // Mensajes por idioma (contexto.idioma: "es" por defecto, o "en").
  var MENSAJES = {
    es: {
      nombre: "Escribe tu nombre y al menos un apellido.",
      nombreLargo: function (n) { return "El nombre es demasiado largo (máximo " + n + " caracteres)."; },
      emailVacio: "Escribe tu correo electrónico.",
      email: "Revisa el correo: debe tener el formato nombre@dominio.es.",
      telefonoVacio: "Escribe un teléfono de contacto.",
      telefono: "Revisa el teléfono: usa solo números (9 a 15 cifras) y, si quieres, el prefijo con +.",
      ruta: "Elige una de las rutas.",
      fecha: "Elige una fecha disponible en el calendario.",
      fechaPasada: "La fecha elegida ya ha pasado.",
      participantes: "Indica cuántas personas participaréis (1 o más).",
      plazas: function (n) { return "Para esta fecha quedan " + n + (n === 1 ? " plaza." : " plazas."); },
      comentarios: function (n) { return "Los comentarios no pueden superar " + n + " caracteres."; },
      privacidad: "Debes aceptar la política de privacidad para enviar la solicitud.",
      privacidadInscripcion: "Debes aceptar la política de privacidad para inscribirte.",
      condiciones: "Debes aceptar las condiciones de participación.",
      convocatoria: "Esta jornada no admite inscripciones en este momento.",
      sinPlazas: "No quedan plazas libres en esta jornada.",
      duplicada: "Ya hay una inscripción con este correo electrónico en esta jornada.",
      adicional: function (etq) { return "Completa este dato: " + etq + "."; },
      adicionalLargo: function (n) { return "Este dato no puede superar " + n + " caracteres."; },
      entidad: "Indica la administración u organismo al que representas.",
      entidadLarga: function (n) { return "El nombre del organismo es demasiado largo (máximo " + n + " caracteres)."; },
      mensaje: "Cuéntanos brevemente tu propuesta (mínimo 20 caracteres).",
      mensajeLargo: function (n) { return "El mensaje no puede superar " + n + " caracteres."; },
      telefonoOpcional: "Revisa el teléfono: usa solo números (9 a 15 cifras) y, si quieres, el prefijo con +.",
      privacidadPropuesta: "Debes aceptar la política de privacidad para enviar la propuesta.",
    },
    en: {
      nombre: "Enter your first name and at least one surname.",
      nombreLargo: function (n) { return "The name is too long (maximum " + n + " characters)."; },
      emailVacio: "Enter your email address.",
      email: "Check your email: it should look like name@domain.com.",
      telefonoVacio: "Enter a contact phone number.",
      telefono: "Check the phone number: use digits only (9 to 15) and, if you like, the country code with +.",
      ruta: "Choose one of the routes.",
      fecha: "Choose an available date in the calendar.",
      fechaPasada: "The chosen date has already passed.",
      participantes: "Enter how many people will take part (1 or more).",
      plazas: function (n) { return "Only " + n + (n === 1 ? " place is" : " places are") + " left for this date."; },
      comentarios: function (n) { return "Comments cannot be longer than " + n + " characters."; },
      privacidad: "You must accept the privacy policy to send the request.",
      privacidadInscripcion: "You must accept the privacy policy to sign up.",
      condiciones: "You must accept the conditions of participation.",
      convocatoria: "This day is not accepting sign-ups at the moment.",
      sinPlazas: "There are no places left on this day.",
      duplicada: "There is already a sign-up with this email address for this day.",
      adicional: function (etq) { return "Please fill in: " + etq + "."; },
      adicionalLargo: function (n) { return "This answer cannot be longer than " + n + " characters."; },
      entidad: "Enter the public authority or organisation you represent.",
      entidadLarga: function (n) { return "The organisation name is too long (maximum " + n + " characters)."; },
      mensaje: "Briefly describe your proposal (at least 20 characters).",
      mensajeLargo: function (n) { return "The message cannot be longer than " + n + " characters."; },
      telefonoOpcional: "Check the phone number: use digits only (9 to 15) and, if you like, the country code with +.",
      privacidadPropuesta: "You must accept the privacy policy to send the proposal.",
    },
  };

  function texto(v) {
    return typeof v === "string" ? v.trim() : "";
  }

  function fechaValida(f) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return false;
    var p = f.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }

  function aceptado(v) {
    return v === true || v === "on" || v === "true";
  }

  // Comprobaciones comunes de nombre, correo y teléfono (reservas, inscripciones y propuestas).
  function comprobarPersona(limpio, e, M, telefonoOpcional) {
    if (limpio.nombre.length < 3 || !/\s/.test(limpio.nombre))
      e.nombre = M.nombre;
    else if (limpio.nombre.length > LIMITES.nombre)
      e.nombre = M.nombreLargo(LIMITES.nombre);

    if (!limpio.email) e.email = M.emailVacio;
    else if (limpio.email.length > LIMITES.email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(limpio.email))
      e.email = M.email;

    var digitos = limpio.telefono.replace(/\D/g, "");
    if (!limpio.telefono) { if (!telefonoOpcional) e.telefono = M.telefonoVacio; }
    else if (!/^\+?[\d\s().-]+$/.test(limpio.telefono) || digitos.length < 9 || digitos.length > 15 || limpio.telefono.length > LIMITES.telefono)
      e.telefono = M.telefono;
  }

  function comprobarParticipantes(limpio, e, M, max) {
    if (!Number.isInteger(limpio.participantes) || limpio.participantes < 1)
      e.participantes = M.participantes;
    else if (Number.isFinite(max) && limpio.participantes > max)
      e.participantes = M.plazas(max);
  }

  // datos: objeto con los campos del formulario.
  // contexto: { rutas: [ids], plazas: número de plazas libres para esa fecha y ruta,
  //             hoy: "AAAA-MM-DD", requierePrivacidad: bool, idioma: "es" | "en" }
  // Devuelve { valido, errores: { campo: mensaje }, limpio }.
  function validarSolicitud(datos, contexto) {
    datos = datos || {};
    contexto = contexto || {};
    var e = {};
    var M = MENSAJES[contexto.idioma] || MENSAJES.es;
    var limpio = {
      nombre: texto(datos.nombre).replace(/\s+/g, " "),
      email: texto(datos.email).toLowerCase(),
      telefono: texto(datos.telefono),
      ruta: texto(datos.ruta),
      fecha: texto(datos.fecha),
      participantes: Number(datos.participantes),
      comentarios: texto(datos.comentarios),
      privacidad: aceptado(datos.privacidad),
    };

    comprobarPersona(limpio, e, M, false);

    if (!limpio.ruta || (contexto.rutas && contexto.rutas.indexOf(limpio.ruta) === -1))
      e.ruta = M.ruta;

    if (!fechaValida(limpio.fecha)) e.fecha = M.fecha;
    else if (contexto.hoy && limpio.fecha < contexto.hoy) e.fecha = M.fechaPasada;

    comprobarParticipantes(limpio, e, M, Number(contexto.plazas));

    if (limpio.comentarios.length > LIMITES.comentarios)
      e.comentarios = M.comentarios(LIMITES.comentarios);

    if (contexto.requierePrivacidad && !limpio.privacidad)
      e.privacidad = M.privacidad;

    return { valido: Object.keys(e).length === 0, errores: e, limpio: limpio };
  }

  // Inscripción gratuita en una jornada ambiental. No incluye ningún dato de pago.
  // contexto: { convocatoria: objeto de jornadas.json, abierta: bool (ya calculado
  //             por quien llama: estado, autorizaciones, colaboración, fecha y cierre),
  //             plazas: plazas libres, inscritos: [correos ya inscritos, solo en el servidor],
  //             duplicada: bool (comprobación previa hecha por quien llama), idioma }
  function validarInscripcion(datos, contexto) {
    datos = datos || {};
    contexto = contexto || {};
    var e = {};
    var M = MENSAJES[contexto.idioma] || MENSAJES.es;
    var conv = contexto.convocatoria || {};
    var limpio = {
      tipo: "inscripcion-ambiental",
      convocatoria: texto(datos.convocatoria),
      nombre: texto(datos.nombre).replace(/\s+/g, " "),
      email: texto(datos.email).toLowerCase(),
      telefono: texto(datos.telefono),
      participantes: Number(datos.participantes),
      adicionales: {},
      condiciones: aceptado(datos.condiciones),
      privacidad: aceptado(datos.privacidad),
    };

    if (!limpio.convocatoria || limpio.convocatoria !== conv.id || !contexto.abierta) {
      e.convocatoria = M.convocatoria;
    } else if (!(Number(contexto.plazas) > 0)) {
      e.convocatoria = M.sinPlazas;
    }

    comprobarPersona(limpio, e, M, false);
    comprobarParticipantes(limpio, e, M, Number(contexto.plazas));

    var inscritos = Array.isArray(contexto.inscritos) ? contexto.inscritos : [];
    if (!e.email && (contexto.duplicada || inscritos.some(function (c) { return texto(c).toLowerCase() === limpio.email; })))
      e.email = M.duplicada;

    (Array.isArray(conv.camposAdicionales) ? conv.camposAdicionales : []).forEach(function (c) {
      if (!c || !c.id) return;
      var v = texto(datos["extra-" + c.id]);
      if (c.tipo === "casilla") v = aceptado(datos["extra-" + c.id]) ? "sí" : "";
      if (c.obligatorio && !v) e["extra-" + c.id] = M.adicional(c.etiqueta && (c.etiqueta[contexto.idioma] || c.etiqueta.es || c.etiqueta) || c.id);
      else if (v.length > LIMITES.adicional) e["extra-" + c.id] = M.adicionalLargo(LIMITES.adicional);
      else if (c.tipo === "seleccion" && v && Array.isArray(c.opciones) && !c.opciones.some(function (o) { return (o.valor || o) === v; }))
        e["extra-" + c.id] = M.adicional(c.etiqueta && (c.etiqueta[contexto.idioma] || c.etiqueta.es || c.etiqueta) || c.id);
      if (v) limpio.adicionales[c.id] = v;
    });

    if (!limpio.condiciones) e.condiciones = M.condiciones;
    if (!limpio.privacidad) e.privacidad = M.privacidadInscripcion;

    return { valido: Object.keys(e).length === 0, errores: e, limpio: limpio };
  }

  // Propuesta de colaboración institucional (formulario de contacto con motivo).
  function validarPropuesta(datos, contexto) {
    datos = datos || {};
    contexto = contexto || {};
    var e = {};
    var M = MENSAJES[contexto.idioma] || MENSAJES.es;
    var limpio = {
      motivo: texto(datos.motivo) || "colaboracion-institucional",
      entidad: texto(datos.entidad).replace(/\s+/g, " "),
      nombre: texto(datos.nombre).replace(/\s+/g, " "),
      cargo: texto(datos.cargo).replace(/\s+/g, " "),
      email: texto(datos.email).toLowerCase(),
      telefono: texto(datos.telefono),
      mensaje: texto(datos.mensaje),
      privacidad: aceptado(datos.privacidad),
    };
    if (limpio.entidad.length < 3) e.entidad = M.entidad;
    else if (limpio.entidad.length > LIMITES.entidad) e.entidad = M.entidadLarga(LIMITES.entidad);
    comprobarPersona(limpio, e, M, true);
    if (limpio.cargo.length > LIMITES.entidad) e.cargo = M.entidadLarga(LIMITES.entidad);
    if (limpio.mensaje.length < 20) e.mensaje = M.mensaje;
    else if (limpio.mensaje.length > LIMITES.comentarios) e.mensaje = M.mensajeLargo(LIMITES.comentarios);
    if (!limpio.privacidad) e.privacidad = M.privacidadPropuesta;
    return { valido: Object.keys(e).length === 0, errores: e, limpio: limpio };
  }

  var api = { validarSolicitud: validarSolicitud, validarInscripcion: validarInscripcion, validarPropuesta: validarPropuesta, LIMITES: LIMITES };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.ReservasValidacion = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
