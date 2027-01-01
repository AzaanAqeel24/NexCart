
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const python=path.join(root,".venv",process.platform==="win32"?"Scripts/python.exe":"bin/python");
if(!existsSync(python)){console.error("Create the project Python virtual environment and install backend/requirements.txt first. See README.md.");process.exit(1);}
const mode=process.argv[2]||"full";
const run=(command,args)=>spawn(command,args,{cwd:root,stdio:"inherit",windowsHide:true});
const backendArgs=["-m","uvicorn","backend.main:app","--host","127.0.0.1","--port","8000"];
if(mode==="admin"||mode==="test"||mode==="backend"){
 const args=mode==="admin"?["-m","backend.main","create-admin"]:mode==="test"?["-m","pytest","-p","no:cacheprovider","backend/test_api.py","-q"]:backendArgs;
 const child=run(python,args);process.on("SIGINT",()=>child.kill());child.on("exit",code=>process.exit(code??1));
}else{
 const children=[run(python,backendArgs),run(process.execPath,[path.join(root,"node_modules","vite","bin","vite.js"),"--host","127.0.0.1","--port","5173","--strictPort"])];
 let stopping=false;
 const stop=(code=0)=>{if(stopping)return;stopping=true;for(const child of children){if(!child.killed)child.kill();}process.exitCode=code;};
 process.on("SIGINT",()=>stop());process.on("SIGTERM",()=>stop());
 children.forEach(child=>{child.on("error",err=>{console.error(err.message);stop(1);});child.on("exit",code=>stop(code??0));});
}
