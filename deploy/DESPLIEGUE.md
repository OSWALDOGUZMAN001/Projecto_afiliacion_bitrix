# Despliegue en el servidor (Ubuntu Server 24.04 + Apache)

Servidor: `192.160.1.77`

Cómo queda montado:

```
Navegador ──► Apache :80 ──┬─ /      ► /opt/afiliaciones-bitrix/dist   (página)
                           └─ /api   ► Node 127.0.0.1:3000             (backend)
                                          └─► PostgreSQL 16 (local)
                                          └─► Bitrix24 (webhook)
```

El equipo local sigue funcionando igual (`npm run dev` + backend en `localhost:3000`).
Nada de esto cambia el local.

Todos los comandos se ejecutan en el servidor con un usuario que tenga `sudo`.

---

## 1. Paquetes

```bash
sudo apt update
sudo apt install -y git curl postgresql apache2

# Node.js 22 (Astro 7 necesita 22.12 o superior)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v

# Módulos de Apache para reenviar /api al backend
sudo a2enmod proxy proxy_http
```

## 2. Base de datos

Cambie `CLAVE_SEGURA` por una contraseña propia (no use `admin123`).

```bash
sudo -u postgres psql -c "CREATE USER afiliaciones WITH PASSWORD 'CLAVE_SEGURA';"
sudo -u postgres psql -c "CREATE DATABASE afiliaciones OWNER afiliaciones;"
```

PostgreSQL queda escuchando solo dentro del servidor (no se abre el puerto 5432).

## 3. Usuario y código

```bash
sudo useradd --system --create-home --home-dir /home/afiliaciones --shell /bin/bash afiliaciones
sudo mkdir -p /opt/afiliaciones-bitrix
sudo chown afiliaciones: /opt/afiliaciones-bitrix

sudo -u afiliaciones -H git clone https://github.com/OSWALDOGUZMAN001/projecto_afiliacion_bitrix.git /opt/afiliaciones-bitrix
```

## 4. Configuración del backend (`backend/.env`)

Aquí va el webhook de Bitrix. Este archivo **no** se sube a GitHub.

```bash
sudo -u afiliaciones nano /opt/afiliaciones-bitrix/backend/.env
```

Contenido:

```
DATABASE_URL="postgresql://afiliaciones:CLAVE_SEGURA@localhost:5432/afiliaciones"
BITRIX_WEBHOOK="https://comfacundi.bitrix24.es/rest/USUARIO/TOKEN/"
HOST="127.0.0.1"
PORT=3000
```

Si la contraseña tiene caracteres como `@ : / # ?`, use una sin ellos o cámbielos en la URL
(`@` → `%40`).

```bash
sudo chmod 600 /opt/afiliaciones-bitrix/backend/.env
```

## 5. Servicio del backend

```bash
sudo cp /opt/afiliaciones-bitrix/deploy/afiliaciones-backend.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable afiliaciones-backend
```

## 6. Instalar, compilar y arrancar

```bash
sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh
```

Esto descarga el código, instala dependencias, genera la página, crea las tablas
(`prisma migrate deploy`) y arranca el backend.

Cargue los asesores (solo la primera vez; si va a pasar los datos del local, vea el punto 9):

```bash
cd /opt/afiliaciones-bitrix/backend && sudo -u afiliaciones -H npm run seed
```

## 7. Sitio en Apache

```bash
sudo cp /opt/afiliaciones-bitrix/deploy/afiliaciones.conf /etc/apache2/sites-available/
sudo a2ensite afiliaciones
sudo a2dissite 000-default      # solo si el servidor no tiene otros sitios en el puerto 80
sudo apache2ctl configtest
sudo systemctl reload apache2
```

Si el servidor ya tiene otro sitio en el puerto 80, use otro puerto: en `afiliaciones.conf`
cambie `<VirtualHost *:80>` por `<VirtualHost *:8080>` y agregue `Listen 8080` en
`/etc/apache2/ports.conf`.

Si el firewall está activo: `sudo ufw allow 'Apache'` (o `sudo ufw allow 8080/tcp`).

## 8. Comprobar

```bash
curl http://127.0.0.1:3000/                     # {"status":"API funcionando",...}
curl http://192.160.1.77/api/companies/resumen?base=CCB-MAILING
```

En el navegador: `http://192.160.1.77/`

Registros del backend:

```bash
sudo journalctl -u afiliaciones-backend -f
```

---

## 9. (Opcional) Pasar al servidor lo que ya se cargó en el local

El servidor y el local tienen **bases de datos distintas**: un NIT cargado desde el local
no aparece como duplicado en el servidor. Cuando termine la aceptación, pase los datos
del local al servidor y desde ahí trabaje solo en el servidor.

En el PC con Windows (PowerShell, con Docker encendido):

```powershell
docker exec afiliaciones-db pg_dump -U admin -d afiliaciones --data-only --no-owner --exclude-table=_prisma_migrations -f /tmp/datos.sql
docker cp afiliaciones-db:/tmp/datos.sql .
scp datos.sql USUARIO@192.160.1.77:/tmp/
```

En el servidor (con las tablas ya creadas por el paso 6 y **sin** haber corrido el seed;
si ya lo corrió, primero `sudo -u postgres psql -d afiliaciones -c 'TRUNCATE "Asesor","Empresa","Carga" CASCADE;'`):

```bash
sudo -u postgres psql -d afiliaciones -v ON_ERROR_STOP=1 -c 'SET session_replication_role = replica;' -f /tmp/datos.sql
rm /tmp/datos.sql
```

---

## Actualizar después de cambios

```bash
sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh            # rama master
sudo bash /opt/afiliaciones-bitrix/deploy/actualizar.sh importacion-asesores   # otra rama
```
