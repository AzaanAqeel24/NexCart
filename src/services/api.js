
import { backendRequest } from "./backend";
import { decorateProduct } from "./media";
const API = "https://dummyjson.com";
const CACHE = "nexcart-dummyjson-catalogue-v1";
let cataloguePromise;
let fromBackend = false;
export function invalidateCatalogue(){cataloguePromise=undefined;fromBackend=false;}
async function request(endpoint) {
  const response = await fetch(API + endpoint, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Request failed (" + response.status + ").");
  return response.json();
}
const valid = (products) => Array.isArray(products) && products.length > 0 &&
  products.every((p) => typeof p.id === "number" && typeof p.title === "string" && p.thumbnail?.startsWith("https://cdn.dummyjson.com/"));
async function cachedCatalogue() {
  try {
    const cached = JSON.parse(localStorage.getItem(CACHE) || "null");
    if (valid(cached)) return cached;
  } catch {}
  return (await import("./dummyjsonSnapshot.json")).default;
}
async function loadCatalogue(){
  try{
    const data=await backendRequest("/products",{signal:AbortSignal.timeout(2500)});
    if(Array.isArray(data.products)){fromBackend=true;return data.products.map(p=>({...p,backend:true}));}
  }catch{}
  fromBackend=false;
  try{
    const data=await request("/products?limit=0");
    if(!valid(data.products))throw new Error("Invalid catalogue");
    try{localStorage.setItem(CACHE,JSON.stringify(data.products));}catch{}
    return data.products;
  }catch{return (await cachedCatalogue()).map(p=>({...p,offline:true}));}
}
function catalogue(){if(!cataloguePromise)cataloguePromise=loadCatalogue().then(items=>items.map(decorateProduct));return cataloguePromise;}
export async function getHomeProducts(){return [...await catalogue()].sort((a,b)=>b.rating-a.rating).slice(0,12);}
export async function getAllProducts(){return catalogue();}
export async function getCategories(){return [...new Set((await catalogue()).map(p=>p.category))].sort();}
export async function getProductById(id){
  const products=await catalogue();
  const known=products.find(item=>String(item.id)===String(id));
  if(known)return known;
  if(fromBackend)throw new Error("Product not found.");
  return decorateProduct(await request("/products/"+encodeURIComponent(id)));
}
