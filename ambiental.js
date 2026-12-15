// Página «Compromiso ambiental»: fichas de iniciativas, próximas jornadas,
// inscripción gratuita, propuesta de colaboración e indicadores de impacto.
//
// Los datos están en jornadas.json (convocatorias, indicadores y direcciones de
// envío) y los textos de la interfaz en #datos-ambiental. La validación es la
// misma que usan las reservas (reservas-validacion.v2.js).
//
// Las inscripciones ambientales son gratuitas y van separadas de las reservas de
// rutas: tienen su propio tipo ("inscripcion-ambiental"), su propia dirección de
// envío (envio.inscripciones) y no piden ningún dato de pago.
//
// Contrato con el servidor que reciba las inscripciones (cuando exista):
//   POST envio.inscripciones, cuerpo JSON con los datos validados.
//   2xx -> inscripción registrada; puede devolver { "plazasLibres": n }.
//   409 -> ya existe una inscripción con ese correo en esa convocatoria.
//   410 -> inscripciones cerradas, cancelada o finalizada.
//   422 con { "error": "completa" } -> no quedan plazas suficientes.
//   El servidor debe repetir la validación (validarInscripcion), controlar el aforo,
//   los duplicados y, si existe correo operativo, enviar la confirmación.
// Sin dirección de envío no se muestra el botón de inscripción y no se simula nada.
(function () {
  "use strict";
  var nodo = document.getElementById("datos-ambiental");
  if (!nodo) return;
  var T = JSON.parse(nodo.textContent);
  var V = window.ReservasValidacion || null;
  var idioma = T.idioma;

  function $(id) { return document.getElementById(id); }
  function el(tag, clase, texto) {
    var n = document.createElement(tag);
    if (clase) n.className = clase;
    if (texto != null) n.textContent = texto;
    return n;
  }
  function loc(v) {
    if (v == null) return v;
    if (typeof v === "object" && !Array.isArray(v)) return v[idioma] != null ? v[idioma] : v.es;
    return v;
  }
  function plantilla(s, d) {
    return String(s).replace(/\{(\w+)\}/g, function (_, k) { return d[k] != null ? d[k] : ""; });
  }
  function dosDig(n) { return String(n).padStart(2, "0"); }
  var ahora = new Date();
  var hoy = ahora.getFullYear() + "-" + dosDig(ahora.getMonth() + 1) + "-" + dosDig(ahora.getDate());
  var horaAhora = dosDig(ahora.getHours()) + ":" + dosDig(ahora.getMinutes());
  var fmtLargo = new Intl.DateTimeFormat(T.locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  var fmtDia = new Intl.DateTimeFormat(T.locale, { day: "numeric", timeZone: "UTC" });
  var fmtMes = new Intl.DateTimeFormat(T.locale, { month: "short", year: "numeric", timeZone: "UTC" });
  var fmtNum = new Intl.NumberFormat(T.locale);
  function utc(f) {
    var p = f.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  }
  function fechaOk(f) { return typeof f === "string" && /^\d{4}-\d{2}-\d{2}$/.test(f); }

  // ---------------------------------------------------------------------------
  // Estado de una convocatoria. Solo "abierta" admite inscripciones.
  function libresDe(c) {
    return Math.max(0, Math.floor(Number(c.plazas) || 0) - Math.floor(Number(c.inscritos) || 0));
  }
  function estadoDe(c) {
    if (c.estado === "cancelada") return "cancelada";
    if (c.estado === "finalizada") return "finalizada";
    if (fechaOk(c.fecha) && (c.fecha < hoy || (c.fecha === hoy && c.horaFin && c.horaFin <= horaAhora))) return "finalizada";
    if (c.estado === "cerrada") return "cerrada";
    if (c.estado !== "abierta" || c.colaboracionConfirmada !== true || c.autorizaciones !== true || !fechaOk(c.fecha)) return "pendiente";
    if (c.cierreInscripcion && new Date(c.cierreInscripcion) <= ahora) return "cerrada";
    if (libresDe(c) <= 0) return "completa";
    return "abierta";
  }

  // Fichas de iniciativas
  var fichas = {};
  Array.prototype.forEach.call(document.querySelectorAll("[data-iniciativa]"), function (f) {
    fichas[f.dataset.iniciativa] = f;
  });
  function nombreIniciativa(id) {
    var f = fichas[id];
    return f ? f.querySelector("h3").textContent : "";
  }

  // ---------------------------------------------------------------------------
  // «Más información»: ventana con la ficha completa.
  var dlg = $("ca-dialogo");
  var origenDlg = null;
  var irAJornadas = false;
  if (dlg && typeof dlg.showModal === "function") {
    document.addEventListener("click", function (ev) {
      var a = ev.target.closest("[data-mas-info]");
      if (!a || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
      var f = fichas[a.dataset.masInfo];
      if (!f) return;
      ev.preventDefault();
      var img = f.querySelector("img");
      $("dlg-img").src = img.currentSrc || img.src;
      $("dlg-img").alt = img.alt;
      $("dlg-cat").textContent = f.querySelector(".ca-ini-cat").textContent;
      $("dlg-t").textContent = f.querySelector("h3").textContent;
      $("dlg-desc").textContent = f.querySelector(".ca-ini-desc").textContent;
      $("dlg-estado").textContent = f.querySelector("[data-estado-iniciativa] dd").textContent;
      $("dlg-ver").setAttribute("href", f.dataset.jornada ? "#jor-" + f.dataset.jornada : "#jornadas");
      origenDlg = a;
      irAJornadas = false;
      dlg.showModal();
      $("dlg-cerrar").focus();
    });
    $("dlg-cerrar").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("click", function (ev) { if (ev.target === dlg) dlg.close(); });
    $("dlg-ver").addEventListener("click", function () { irAJornadas = true; dlg.close(); });
    dlg.addEventListener("close", function () {
      $("dlg-img").src = "data:,";
      if (irAJornadas) {
        var destino = document.querySelector($("dlg-ver").getAttribute("href"));
        var foco = destino && (destino.querySelector("h3") || destino);
        var t = $("jornadas-t");
        window.setTimeout(function () { (foco && foco.id ? foco : t).focus({ preventScroll: true }); }, 0);
      } else if (origenDlg) {
        origenDlg.focus();
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Errores de formulario (mismo patrón que el formulario de reservas).
  function limpiarErrores(form, lista) {
    form.querySelectorAll("[aria-invalid]").forEach(function (c) { c.removeAttribute("aria-invalid"); });
    form.querySelectorAll(".campo-error").forEach(function (p) { p.textContent = ""; p.hidden = true; });
    lista.hidden = true;
    lista.querySelector("ul").textContent = "";
  }
  function mostrarErrores(form, lista, pref, errores, anclaPorDefecto) {
    var ul = lista.querySelector("ul");
    Object.keys(errores).forEach(function (campo) {
      var control = form.querySelector('[name="' + campo + '"]:not([type="hidden"])');
      var p = $(pref + "err-" + campo);
      if (p) { p.textContent = errores[campo]; p.hidden = false; }
      if (control) control.setAttribute("aria-invalid", "true");
      var li = el("li");
      var a = el("a", null, errores[campo]);
      a.href = "#" + (control && control.id ? control.id : anclaPorDefecto);
      li.appendChild(a);
      ul.appendChild(li);
    });
    lista.hidden = false;
    lista.focus();
  }
  function datosDe(form) {
    var d = {};
    new FormData(form).forEach(function (v, k) { d[k] = v; });
    form.querySelectorAll('input[type="checkbox"]').forEach(function (c) { d[c.name] = c.checked; });
    return d;
  }

  // ---------------------------------------------------------------------------
  // Datos de jornadas.json
  var cfg = { envio: {}, convocatorias: [], indicadores: {} };

  // --- Propuesta de colaboración -------------------------------------------
  var cForm = $("c-form");
  var cAbrir = $("col-abrir");
  if (cForm && cAbrir && V) {
    var cErr = $("c-errores");
    var cEstado = $("c-estado");
    var cBtn = $("c-enviar");
    cAbrir.setAttribute("aria-expanded", "false");
    cAbrir.addEventListener("click", function (ev) {
      ev.preventDefault();
      cForm.hidden = false;
      cAbrir.setAttribute("aria-expanded", "true");
      $("proponer").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
      $("c-form-t").focus({ preventScroll: true });
    });
    cForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      limpiarErrores(cForm, cErr);
      cEstado.hidden = true;
      var d = datosDe(cForm);
      if (d.web) return;
      var r = V.validarPropuesta(d, { idioma: idioma });
      if (!r.valido) { mostrarErrores(cForm, cErr, "c", r.errores, "c-form-t"); return; }
      var destino = cfg.envio && cfg.envio.propuestas;
      if (!destino) {
        cEstado.textContent = T.propuestaDemo;
        cEstado.hidden = false;
        cEstado.focus();
        return;
      }
      cBtn.disabled = true;
      cBtn.textContent = T.enviando;
      fetch(destino, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(r.limpio) })
        .then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          cForm.reset();
          cEstado.textContent = T.propuestaOk;
          cEstado.hidden = false;
          cEstado.focus();
        })
        .catch(function () { mostrarErrores(cForm, cErr, "c", { envio: T.errorEnvio }, "c-form-t"); })
        .then(function () { cBtn.disabled = false; cBtn.textContent = T.enviarPropuesta; });
    });
  }

  // --- Próximas jornadas -----------------------------------------------------
  var lista = $("jornadas-lista");
  var vacio = $("jornadas-vacio");
  var bloqueIns = $("inscripcion");
  var iForm = $("i-form");
  var iErr = $("i-errores");
  var iExito = $("i-exito");
  var iBtn = $("i-enviar");
  var actual = null; // convocatoria elegida

  // Inscripciones hechas desde este navegador (huella del correo, no el correo).
  var CLAVE = "canuto-inscripciones-ambientales";
  function huella(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function locales() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; }
  }
  function yaInscrito(id, email) {
    var l = locales()[id];
    return Array.isArray(l) && l.indexOf(huella(email)) !== -1;
  }
  function guardarLocal(id, email) {
    try {
      var l = locales();
      (l[id] = l[id] || []).push(huella(email));
      localStorage.setItem(CLAVE, JSON.stringify(l));
    } catch (e) {}
  }

  function duracionDe(c) {
    if (c.duracion) return loc(c.duracion);
    if (!/^\d{2}:\d{2}$/.test(c.horaInicio || "") || !/^\d{2}:\d{2}$/.test(c.horaFin || "")) return "";
    var a = c.horaInicio.split(":").map(Number), b = c.horaFin.split(":").map(Number);
    var min = (b[0] * 60 + b[1]) - (a[0] * 60 + a[1]);
    if (min <= 0) return "";
    var h = Math.floor(min / 60), m = min % 60;
    return h && m ? plantilla(T.horasMin, { h: h, m: m }) : h ? plantilla(T.horas, { h: h }) : plantilla(T.minutos, { m: m });
  }

  function listaTextos(v) {
    v = loc(v);
    if (!v) return [];
    return (Array.isArray(v) ? v : [v]).filter(function (x) { return typeof x === "string" && x.trim(); });
  }

  function pintarJornadas() {
    var visibles = cfg.convocatorias.filter(function (c) {
      return c && c.id && fichas[c.iniciativa] && estadoDe(c) !== "finalizada";
    }).sort(function (a, b) { return String(a.fecha || "9999").localeCompare(String(b.fecha || "9999")); });

    // Estado de cada ficha de iniciativa
    Object.keys(fichas).forEach(function (id) {
      var f = fichas[id];
      var suyas = visibles.filter(function (c) { return c.iniciativa === id && estadoDe(c) !== "cancelada"; });
      var abierta = suyas.filter(function (c) { return estadoDe(c) === "abierta"; })[0];
      var programada = suyas.filter(function (c) { return fechaOk(c.fecha) && estadoDe(c) !== "pendiente"; })[0];
      var clave = abierta ? "abierta" : programada ? "programada" : "pendiente";
      var caja = f.querySelector("[data-estado-iniciativa]");
      caja.querySelector("dd").textContent = T.estadoIniciativa[clave];
      caja.classList.toggle("es-abierta", clave === "abierta");
      var c = abierta || programada;
      if (c) f.dataset.jornada = c.id; else delete f.dataset.jornada;
      var mas = f.querySelector("[data-mas-info]");
      mas.setAttribute("href", c ? "#jor-" + c.id : "#jornadas");
    });

    lista.textContent = "";
    vacio.hidden = visibles.length > 0;
    lista.hidden = visibles.length === 0;
    var envioActivo = Boolean(cfg.envio && cfg.envio.inscripciones);

    visibles.forEach(function (c) {
      var est = estadoDe(c);
      var li = el("li", "ca-jor estado-" + est);
      li.id = "jor-" + c.id;
      var art = el("article");
      var tId = "jor-" + c.id + "-t";
      art.setAttribute("aria-labelledby", tId);

      var cajaFecha = el("div", "ca-jor-fecha");
      cajaFecha.setAttribute("aria-hidden", "true");
      if (fechaOk(c.fecha)) {
        cajaFecha.appendChild(el("span", "ca-jor-dia", fmtDia.format(utc(c.fecha))));
        cajaFecha.appendChild(el("span", "ca-jor-mes", fmtMes.format(utc(c.fecha))));
      } else {
        cajaFecha.innerHTML = nodoIcono("calendario");
      }
      art.appendChild(cajaFecha);

      var cuerpo = el("div", "ca-jor-cuerpo");
      cuerpo.appendChild(el("p", "ca-ini-cat", nombreIniciativa(c.iniciativa)));
      var h = el("h3", null, loc(c.nombre) || nombreIniciativa(c.iniciativa));
      h.id = tId;
      h.tabIndex = -1;
      cuerpo.appendChild(h);
      var marcas = el("p", "ca-jor-marcas");
      marcas.appendChild(el("span", "ca-jor-estado", T.estados[est]));
      marcas.appendChild(el("span", "ca-jor-gratis", T.gratuita));
      cuerpo.appendChild(marcas);

      var dl = el("dl", "ca-jor-datos");
      function dato(et, v) {
        if (v == null || v === "") return;
        var d = el("div");
        d.appendChild(el("dt", null, et));
        d.appendChild(el("dd", null, v));
        dl.appendChild(d);
      }
      dato(T.campos.fecha, fechaOk(c.fecha) ? fmtLargo.format(utc(c.fecha)) : T.fechaPendiente);
      if (c.horaInicio && c.horaFin) dato(T.campos.horario, c.horaInicio + " " + T.a + " " + c.horaFin);
      dato(T.campos.duracion, duracionDe(c));
      dato(T.campos.punto, loc(c.puntoEncuentro));
      if (Number(c.plazas) > 0 && est !== "cancelada") dato(T.campos.plazas, plantilla(T.plazasDe, { libres: libresDe(c), total: Math.floor(Number(c.plazas)) }));
      if (Number(c.edadMinima) > 0) dato(T.campos.edad, plantilla(T.anios, { n: Number(c.edadMinima) }));
      if (c.colaboracionConfirmada === true && loc(c.entidadColaboradora)) dato(T.campos.entidad, loc(c.entidadColaboradora));
      cuerpo.appendChild(dl);

      var bloques = [["matNecesario", c.materialNecesario], ["matProporcionado", c.materialProporcionado], ["requisitos", c.requisitos], ["seguridad", c.seguridad]];
      var rej = el("div", "ca-jor-listas");
      bloques.forEach(function (b) {
        var items = listaTextos(b[1]);
        if (!items.length) return;
        var d = el("div");
        d.appendChild(el("h4", null, T.campos[b[0]]));
        var ul = el("ul");
        items.forEach(function (x) { ul.appendChild(el("li", null, x)); });
        d.appendChild(ul);
        rej.appendChild(d);
      });
      if (rej.children.length) cuerpo.appendChild(rej);

      if (est === "abierta") {
        if (envioActivo && V) {
          var b = el("button", "boton");
          b.type = "button";
          b.dataset.inscribir = c.id;
          b.appendChild(document.createTextNode(T.inscribirse));
          b.appendChild(el("span", "sr-only", " " + T.inscribirseSr + " " + (loc(c.nombre) || nombreIniciativa(c.iniciativa))));
          var p = el("p", "ca-jor-accion");
          p.appendChild(b);
          cuerpo.appendChild(p);
        } else {
          cuerpo.appendChild(el("p", "ca-jor-aviso", T.sinEnvio));
        }
      }
      art.appendChild(cuerpo);
      li.appendChild(art);
      lista.appendChild(li);
    });

    // Si la convocatoria del formulario ya no admite inscripciones, se cierra.
    if (actual && estadoDe(actual) !== "abierta") cerrarFormulario();
  }

  function nodoIcono(n) {
    var ref = document.querySelector(".ca-vacio-ico svg");
    return n === "calendario" && ref ? ref.outerHTML : "";
  }

  // --- Formulario de inscripción -------------------------------------------
  function campoAdicional(c) {
    var id = "i-extra-" + c.id;
    var nombre = "extra-" + c.id;
    var etq = loc(c.etiqueta) || c.id;
    var caja = el("div", "campo" + (c.tipo === "casilla" ? " campo-check" : ""));
    var label = el("label", null, etq);
    label.htmlFor = id;
    var ctl;
    if (c.tipo === "seleccion") {
      ctl = el("select");
      var vacia = el("option", null, "");
      vacia.value = "";
      ctl.appendChild(vacia);
      (c.opciones || []).forEach(function (o) {
        var op = el("option", null, loc(o.etiqueta) || o.valor || o);
        op.value = o.valor || o;
        ctl.appendChild(op);
      });
    } else {
      ctl = el("input");
      ctl.type = c.tipo === "numero" ? "number" : c.tipo === "casilla" ? "checkbox" : "text";
      if (c.tipo === "numero") ctl.inputMode = "numeric";
      if (c.tipo !== "casilla") ctl.maxLength = 300;
    }
    ctl.id = id;
    ctl.name = nombre;
    if (c.obligatorio) ctl.required = true;
    ctl.setAttribute("aria-describedby", "ierr-" + nombre);
    var err = el("p", "campo-error");
    err.id = "ierr-" + nombre;
    err.hidden = true;
    if (c.tipo === "casilla") { caja.appendChild(ctl); caja.appendChild(label); }
    else { caja.appendChild(label); caja.appendChild(ctl); }
    caja.appendChild(err);
    return caja;
  }

  function abrirFormulario(c) {
    if (estadoDe(c) !== "abierta" || !(cfg.envio && cfg.envio.inscripciones)) return;
    actual = c;
    iForm.reset();
    limpiarErrores(iForm, iErr);
    $("i-convocatoria").value = c.id;
    var res = $("i-resumen");
    res.textContent = "";
    var fecha = fmtLargo.format(utc(c.fecha)) + (c.horaInicio ? ", " + c.horaInicio + (c.horaFin ? " " + T.a + " " + c.horaFin : "") : "");
    [[T.campos.iniciativa, loc(c.nombre) || nombreIniciativa(c.iniciativa)], [T.campos.fecha, fecha], [T.campos.punto, loc(c.puntoEncuentro)], [T.campos.plazas, String(libresDe(c))]].forEach(function (p) {
      if (!p[1]) return;
      res.appendChild(el("dt", null, p[0]));
      res.appendChild(el("dd", null, p[1]));
    });
    var part = $("i-participantes");
    part.max = String(libresDe(c));
    part.value = "1";
    var extra = $("i-adicionales");
    extra.textContent = "";
    (Array.isArray(c.camposAdicionales) ? c.camposAdicionales : []).forEach(function (x) {
      if (x && x.id) extra.appendChild(campoAdicional(x));
    });
    var cond = $("i-condiciones-texto");
    var textoCond = loc(c.condiciones);
    cond.hidden = !textoCond;
    cond.querySelector("div").textContent = textoCond || "";
    var priv = cfg.privacidad && cfg.privacidad.url;
    var etPriv = $("i-privacidad-et");
    if (priv && !etPriv.querySelector("a")) {
      var a = el("a", null, etPriv.textContent);
      a.href = priv;
      etPriv.textContent = "";
      etPriv.appendChild(a);
    }
    iExito.hidden = true;
    iForm.hidden = false;
    bloqueIns.hidden = false;
    $("i-form-t").focus();
  }

  function cerrarFormulario() {
    actual = null;
    bloqueIns.hidden = true;
  }

  if (lista && iForm) {
    lista.addEventListener("click", function (ev) {
      var b = ev.target.closest("[data-inscribir]");
      if (!b) return;
      var c = cfg.convocatorias.filter(function (x) { return x && x.id === b.dataset.inscribir; })[0];
      if (c) abrirFormulario(c);
    });
    $("i-cancelar").addEventListener("click", function () {
      var id = actual && actual.id;
      cerrarFormulario();
      var b = id && lista.querySelector('[data-inscribir="' + id + '"]');
      if (b) b.focus();
    });

    iForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      limpiarErrores(iForm, iErr);
      if (!actual || !V) return;
      var d = datosDe(iForm);
      if (d.web) return;
      var c = actual;
      var r = V.validarInscripcion(d, {
        convocatoria: c,
        abierta: estadoDe(c) === "abierta" && Boolean(cfg.envio && cfg.envio.inscripciones),
        plazas: libresDe(c),
        duplicada: yaInscrito(c.id, String(d.email || "").trim().toLowerCase()),
        idioma: idioma,
      });
      if (!r.valido) { mostrarErrores(iForm, iErr, "i", r.errores, "i-form-t"); return; }

      iBtn.disabled = true;
      iBtn.textContent = T.enviando;
      fetch(cfg.envio.inscripciones, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(r.limpio),
      })
        .then(function (res) {
          return res.json().catch(function () { return {}; }).then(function (cuerpo) {
            if (res.status === 409) throw { campo: "email", msg: V.validarInscripcion(d, { convocatoria: c, abierta: true, plazas: libresDe(c), duplicada: true, idioma: idioma }).errores.email };
            if (res.status === 410) { c.estado = "cerrada"; throw { campo: "convocatoria", msg: T.errorCerrada }; }
            if (res.status === 422 && cuerpo && cuerpo.error === "completa") {
              if (Number.isFinite(cuerpo.plazasLibres)) c.inscritos = Number(c.plazas) - cuerpo.plazasLibres;
              throw { campo: "participantes", msg: T.errorCompleta };
            }
            if (!res.ok) throw new Error("HTTP " + res.status);
            return cuerpo;
          });
        })
        .then(function (cuerpo) {
          guardarLocal(c.id, r.limpio.email);
          if (cuerpo && Number.isFinite(cuerpo.plazasLibres)) c.inscritos = Number(c.plazas) - cuerpo.plazasLibres;
          else c.inscritos = (Number(c.inscritos) || 0) + r.limpio.participantes;
          iExito.querySelector("[data-exito-t]").textContent = T.exitoT;
          iExito.querySelector("[data-exito-detalle]").textContent = plantilla(T.exitoDetalle, {
            nombre: loc(c.nombre) || nombreIniciativa(c.iniciativa),
            fecha: fmtLargo.format(utc(c.fecha)),
            n: r.limpio.participantes,
            personas: r.limpio.participantes === 1 ? T.persona : T.personas,
          });
          iExito.querySelector("[data-exito-correo]").textContent = cfg.envio.correoConfirmacion ? plantilla(T.exitoCorreo, { email: r.limpio.email }) : T.exitoSinCorreo;
          iForm.reset();
          iForm.hidden = true;
          actual = null;
          pintarJornadas();
          bloqueIns.hidden = false;
          iExito.hidden = false;
          iExito.focus();
        })
        .catch(function (err) {
          var e = {};
          if (err && err.campo) e[err.campo] = err.msg;
          else e.envio = T.errorEnvio;
          mostrarErrores(iForm, iErr, "i", e, "i-form-t");
          if (err && err.campo) pintarJornadas();
        })
        .then(function () {
          iBtn.disabled = false;
          iBtn.textContent = T.enviar;
        });
    });
  }

  // --- Indicadores de impacto ------------------------------------------------
  function pintarIndicadores() {
    var ind = cfg.indicadores || {};
    var claves = ["residuos", "plantas", "participantes", "jornadas"];
    var hay = claves.some(function (k) { return typeof ind[k] === "number" && ind[k] >= 0; });
    var panel = $("impacto-panel");
    if (!panel || !hay) return;
    panel.removeAttribute("data-sin-datos");
    $("impacto-msg").hidden = true;
    claves.forEach(function (k) {
      var li = panel.querySelector('[data-indicador="' + k + '"]');
      if (!li) return;
      var v = li.querySelector(".ca-ind-valor");
      if (typeof ind[k] === "number" && ind[k] >= 0) {
        v.textContent = fmtNum.format(ind[k]);
        v.removeAttribute("aria-hidden");
        li.querySelector(".ca-ind-sin").hidden = true;
      }
    });
    if (fechaOk(ind.actualizado)) {
      var f = $("impacto-fecha");
      f.textContent = plantilla(T.resultadosActualizados, { fecha: fmtLargo.format(utc(ind.actualizado)) });
      f.hidden = false;
    }
  }

  // --- Carga de datos --------------------------------------------------------
  var url = new URL("jornadas.json", document.currentScript ? document.currentScript.src : location.href).href;
  fetch(url, { cache: "no-cache" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (j) {
      cfg = j || cfg;
      cfg.envio = cfg.envio || {};
      cfg.convocatorias = Array.isArray(cfg.convocatorias) ? cfg.convocatorias : [];
      pintarJornadas();
      pintarIndicadores();
      if (location.hash && /^#jor-/.test(location.hash)) {
        var d = document.querySelector(location.hash);
        if (d) d.scrollIntoView();
      }
    })
    .catch(function () { /* Sin datos: se mantiene el estado vacío del HTML. */ });
})();
