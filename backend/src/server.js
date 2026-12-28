import "dotenv/config";

import Fastify from "fastify";
import cors from "@fastify/cors";

import companiesRoutes from "../routes/companies.js";
import asesoresRoutes from "../routes/asesores.js";


const app = Fastify({
    logger:true,

    // Archivos grandes llegan como JSON (8000+ filas ~ 6 MB en formato compacto)
    bodyLimit:60 * 1024 * 1024
});


// permitir Astro

await app.register(cors,{
    origin:true
});


// rutas

app.register(
    companiesRoutes,
    {
        prefix:"/api/companies"
    }
);


app.register(
    asesoresRoutes,
    {
        prefix:"/api/asesores"
    }
);



app.get("/",async()=>{

return {
    status:"API funcionando",
    app:"Afiliaciones Bitrix"
}

});



// Local: 0.0.0.0:3000. En el servidor HOST=127.0.0.1 (solo Apache lo ve)
const PORT = Number(process.env.PORT) || 3000;

const HOST = process.env.HOST || "0.0.0.0";


app.listen({

port:PORT,
host:HOST

})
.then(()=>{

console.log(
`Servidor backend activo ${HOST}:${PORT}`
);

})
.catch(error=>{

console.error(error.message);

process.exit(1);

});
