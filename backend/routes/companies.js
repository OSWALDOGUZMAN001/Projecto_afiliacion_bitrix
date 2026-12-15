import { procesarEmpresas } from "../src/services/uploadService.js";
import prisma from "../src/utils/prisma.js";
import { BASES } from "../src/config/mapeoCampos.js";


export default async function companiesRoutes(app){


    // Resumen de la ultima carga + total historico de empresas creadas.
    // ?base=CCB-PROPIOS filtra por base; sin base, todas.

    app.get("/resumen", async(request)=>{

        const base = BASES[request.query.base] ? request.query.base : undefined;


        const [ultimaCarga, totalCreadas] = await Promise.all([

            prisma.carga.findFirst({
                where:{ base },
                orderBy:{ id:"desc" }
            }),

            prisma.empresa.count({
                where:{ estado:"CREADO", baseDatos:base }
            })

        ]);

        return { ultimaCarga, totalCreadas };

    });



    // Grupos de asesores de una base con reparto automático (CCB-MAILING)

    app.get("/grupos", async(request)=>{

        const grupos = BASES[request.query.base]?.grupos || {};

        const ids = Object.values(grupos).flat();

        const asesores = await prisma.asesor.findMany({
            where:{ id:{ in:ids } }
        });

        return {
            grupos:Object.entries(grupos).map(([nombre, miembros])=>({
                nombre,
                asesores:miembros.map(
                    id=>asesores.find(a=>a.id === id)?.nombre || `ID ${id} (no registrado)`
                )
            }))
        };

    });



    app.post("/", async(request)=>{


        try {


            const {
                nombreArchivo,
                empresas,
                asesorId,
                base,
                grupo
            } = request.body;



            if(!BASES[base]){

                return {
                    success:false,
                    error:`Base de carga no válida. Use: ${Object.keys(BASES).join(" o ")}`
                };

            }



            if(!Array.isArray(empresas) || empresas.length === 0){

                return {
                    success:false,
                    error:"El archivo no tiene registros"
                };

            }



            const resultado =
                await procesarEmpresas(
                    nombreArchivo,
                    empresas,
                    asesorId,
                    base,
                    grupo
                );



            return {

                success:true,

                resultado

            };



        } catch(error){


            console.error(error);


            return {

                success:false,

                error:error.message

            };


        }


    });


}