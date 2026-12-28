import { writeFileSync } from "node:fs";

import prisma from "../src/utils/prisma.js";


/*
Exporta asesores, cargas y empresas a un archivo JSON, para pasarlos
a otra base de datos (por ejemplo del PostgreSQL local al MariaDB del servidor).

Uso: npm run exportar            -> crea datos-afiliaciones.json
     npm run exportar -- otro.json
*/

const archivo = process.argv[2] || "datos-afiliaciones.json";


const datos = {
    fecha:new Date().toISOString(),
    asesores:await prisma.asesor.findMany({ orderBy:{ id:"asc" } }),
    cargas:await prisma.carga.findMany({ orderBy:{ id:"asc" } }),
    empresas:await prisma.empresa.findMany({ orderBy:{ id:"asc" } })
};


writeFileSync(archivo, JSON.stringify(datos, null, 2));


console.log(
    `Exportado ${archivo}: ${datos.asesores.length} asesores, ` +
    `${datos.cargas.length} cargas, ${datos.empresas.length} empresas`
);


await prisma.$disconnect();
