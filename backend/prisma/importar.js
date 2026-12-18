import { readFileSync } from "node:fs";

import prisma from "../src/utils/prisma.js";


/*
Importa el archivo creado con "npm run exportar".

- Asesores: se crean o se actualizan (mismo ID).
- Cargas y empresas: se agregan; si el ID o el NIT ya existe, se omite
  (se puede correr dos veces sin duplicar).

Uso: npm run importar -- datos-afiliaciones.json
*/

const archivo = process.argv[2];

if(!archivo){
    console.error("Indique el archivo: npm run importar -- datos-afiliaciones.json");
    process.exit(1);
}


const datos = JSON.parse(readFileSync(archivo, "utf-8"));


const fechas = (fila, campos)=>{

    for(const campo of campos){
        if(fila[campo]){
            fila[campo] = new Date(fila[campo]);
        }
    }

    return fila;

};


for(const asesor of datos.asesores){

    const fila = fechas({ ...asesor }, [ "fechaCreacion" ]);

    await prisma.asesor.upsert({
        where:{ id:fila.id },
        update:fila,
        create:fila
    });

}


const cargas = await prisma.carga.createMany({
    data:datos.cargas.map(c=>fechas({ ...c }, [ "fechaCarga" ])),
    skipDuplicates:true
});


const empresas = await prisma.empresa.createMany({
    data:datos.empresas.map(e=>fechas({ ...e }, [ "fechaCarga", "fechaBitrix" ])),
    skipDuplicates:true
});


console.log(
    `Importado ${archivo}: ${datos.asesores.length} asesores, ` +
    `${cargas.count} de ${datos.cargas.length} cargas, ` +
    `${empresas.count} de ${datos.empresas.length} empresas (las ya existentes se omiten)`
);


await prisma.$disconnect();
