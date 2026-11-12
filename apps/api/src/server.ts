import dotenv from 'dotenv';dotenv.config();import {app} from './app';
const port=Number(process.env.API_PORT||4000);
app.listen(port,()=>console.log(`Revere API listening on :${port}`));
