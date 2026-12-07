# Fiambrera 🥡 — comida fresca para empresas del Parque Tecnológico de Málaga

Web de pedidos de comida para **empresas** del Parque Tecnológico de Andalucía (PTA), inspirada en el modelo de servicios como QueCocinePeter: se cocina cada mañana, una sola ruta de reparto por el parque, tarifas según el tamaño de la empresa y la empresa elige quién paga.

Proyecto **100% local**: sin Vercel, sin servicios externos, sin dependencias npm. Solo Node.js y una base de datos SQLite en un archivo.

## Arrancar

Necesitas **Node.js 22.13 o superior** (trae SQLite integrado). Compruébalo con `node --version`.

```bash
cd fiambrera
npm start
```

Abre **http://localhost:3000**. La primera vez se crean datos de demostración automáticamente.
El servidor solo escucha en `127.0.0.1`: nadie más de tu red puede entrar.

- `npm run dev` → arranca y se reinicia solo al guardar cambios.
- `npm run reset` → borra la base de datos (`data/fiambrera.db`); al volver a arrancar se regeneran los datos demo.
- Otro puerto: `PORT=4000 npm start` (en Windows PowerShell: `$env:PORT=4000; npm start`).

## Publicado en Vercel (modo demo)

El proyecto también se puede desplegar en Vercel tal cual (`vercel.json` + `api/index.js`):

- Vercel sirve `public/` como estáticos y `/api/*` lo atiende la función `api/index.js`.
- **Modo demo:** la base de datos SQLite vive en `/tmp` de cada instancia y se regenera con los datos de prueba cuando Vercel arranca una instancia nueva. Los pedidos, altas y cambios que hagas **no se guardan de forma permanente** y pueden "desaparecer" si la petición cae en otra instancia. Para uso real habría que pasar los datos a una base de datos externa (por ejemplo Postgres en Supabase).
- Las sesiones van firmadas en la cookie, así que el login con los usuarios de prueba funciona aunque cambie la instancia. Define la variable de entorno `SESSION_SECRET` en Vercel.
- Cualquiera con el enlace puede entrar con los usuarios de prueba (incluida la cocina). Si no quieres que sea público, activa la protección de despliegues en Vercel.

## Usuarios de prueba

| Rol | Email | Contraseña |
|---|---|---|
| Cocina (administración) | admin@fiambrera.local | admin1234 |
| Responsable Orbital Sistemas (32 personas, paga la empresa) | rrhh@orbital.demo | demo1234 |
| Empleada de Orbital | lucia@orbital.demo | demo1234 |
| Empleado de Orbital, vegetariano e intolerante a la lactosa | hugo@orbital.demo | demo1234 |
| Responsable Brisa Data (9 personas, a medias: 5 €/menú) | ana@brisa.demo | demo1234 |
| Empleado de Brisa, alérgico al marisco, con 4,50 € de saldo | pablo@brisa.demo | demo1234 |
| Responsable Verdial Software (18 personas, paga cada persona) | marta@verdial.demo | demo1234 |
| Empleado vegano de Verdial | diego@verdial.demo | demo1234 |

Hay además una empresa pendiente de aprobación (Kraken Robotics) para probar el flujo de altas. Código para unirse a Orbital: `ORB7K2`.

En la pantalla de login hay botones para entrar con un clic con cada usuario.

## Qué incluye

**Público**
- Landing con cómo funciona, menú de la semana, tarifas con calculadora, quién paga, zona de reparto y FAQ.
- Alta de empresa: solo se aceptan empresas con CP 29590 y una calle del PTA (lista editable). Queda pendiente hasta que cocina la aprueba.
- Unirse a una empresa con un código de 6 caracteres (opcionalmente restringido al dominio de email corporativo).

**Personas (empleados)**
- Pedir por días: semana a semana, hasta 21 días vista. Menú completo (entrante + principal + postre) o ligero (principal + postre) y extras.
- Cesta con varios días y pago: la parte de la empresa va a su factura; la parte de la persona se paga con saldo y/o tarjeta (**simulada**, no se cobra nada; tarjeta de prueba 4242 4242 4242 4242).
- Cambiar platos o cancelar **hasta la hora de cierre**. Al cancelar, lo pagado vuelve como saldo.
- Suscripción **semanal (−6%)** o **mensual (−12%)** eligiendo días de la semana (mínimo 3). El chef asigna el plato según dieta y alergias y la persona puede cambiarlo hasta el cierre. Los festivos se saltan solos.
- Perfil con dieta y alergias (aviso al elegir platos con alérgenos).

**Responsable de empresa**
- Panel con tarifa actual y cuántas personas faltan para el siguiente tramo, consumo del mes e importe a facturar.
- Equipo: código de invitación, alta manual (contraseña temporal), activar o desactivar personas.
- Pedidos del equipo por día con gráfico del mes.
- Facturación: **paga la empresa / paga cada persona / a medias (subvención fija por menú)**, extras cubiertos o no, indicaciones de reparto. Facturas mensuales imprimibles.

**Cocina (admin)**
- Hoja de producción por día: cuántas raciones de cada plato, extras, dietas y por empresa.
- Ruta de reparto ordenada, con notas, personas, alergias, marcar entregado e impresión de etiquetas.
- Menú semanal (rotación automática editable por día) y catálogo de platos.
- Aprobación de empresas y orden de la ruta.
- Generación de facturas mensuales y marcar pagadas.
- Ajustes: hora de cierre (por defecto **12:00 del mismo día**, o el día laborable anterior), salida de ruta, ventana de entrega, tarifas por tramos, descuentos, extras, mínimo de menús por empresa y recargo, festivos y calles del PTA.
- **Reloj de demostración**: haz que la app crea que es otra fecha y hora para probar el cierre sin esperar.

## Precios por defecto (inventados, IVA incluido)

| Tramo | Personas activas | Completo | Ligero |
|---|---|---|---|
| Starter | 1–14 | 8,95 € | 7,45 € |
| Team | 15–49 | 7,95 € | 6,60 € |
| Scale | 50–149 | 7,25 € | 5,95 € |
| Campus | 150+ | 6,60 € | 5,40 € |

Suscripción semanal −6%, mensual −12%. Extras: bebida 1,20 €, pan 0,60 €, fruta 0,90 €, postre extra 2,20 €. Reparto gratis desde 3 menús por empresa y día; por debajo, 3,50 € en la factura de la empresa. Todo se cambia en Cocina → Ajustes.

## Revisa antes de usarlo de verdad

- La **lista de calles del PTA** y los **festivos** son de ejemplo: revísalos en Ajustes.
- Los pagos con tarjeta son **simulados**. Para cobrar de verdad habría que integrar una pasarela (Stripe, Redsys…).
- Las facturas son de demostración (datos fiscales de ejemplo, sin numeración legal).

## Estructura

```
server.js            servidor HTTP (estáticos + API)
src/db.js            esquema SQLite y ajustes por defecto
src/api.js           endpoints REST
src/services.js      lógica de pedidos, pagos, suscripciones y facturas
src/pricing.js       tarifas por tamaño y reparto empresa/persona
src/calendar.js      hora de Madrid, días de servicio y cierre de pedidos
src/seed.js, data.js datos de demostración y catálogo de platos
public/              frontend (HTML + CSS + JavaScript sin frameworks)
data/fiambrera.db    base de datos (se crea al arrancar)
```
