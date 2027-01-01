
import React, {createContext,useContext,useState,useEffect,useMemo} from "react";
import {Link,useLocation} from "react-router-dom";
import {getAllProducts} from "../services/api";
import {formatPrice,getSalePrice,PKR_PER_USD} from "../utils/formatPrice";
const CompareContext=createContext(null);
const key="nexcart-compare-v2";
export function CompareProvider({children}){
 const [selected,setSelected]=useState(()=>{try{const v=JSON.parse(localStorage.getItem(key)||"[]");return Array.isArray(v)?v.filter(p=>p&&p.id&&p.title).slice(0,3):[]}catch{return []}});
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(selected))}catch{}},[selected]);
 const [hint,setHint]=useState("");
 function toggle(p){setHint("");setSelected(old=>old.some(x=>x.id===p.id)?old.filter(x=>x.id!==p.id):old.length<3?[...old,p]:old);}
 function remove(id){setSelected(old=>old.filter(x=>x.id!==id));setHint("");}
 function add(p){if(!p)return; if(selected.length===3&&!selected.some(x=>x.id===p.id)){setHint("Remove a product before adding another.");return;}setSelected(old=>old.some(x=>x.id===p.id)?old:old.length<3?[...old,p]:old);}
 return <CompareContext.Provider value={{selected,toggle,remove,add,clear:()=>{setSelected([]);setHint("")},hint}}>{children}</CompareContext.Provider>;
}
export const useCompare=()=>useContext(CompareContext);
export function CompareToggle({product}){
 const {selected,toggle}=useCompare(),checked=selected.some(x=>x.id===product.id);
 return <label className={"nx-compare-toggle"+(checked?" checked":"")} title={!checked&&selected.length>=3?"Remove one product to compare another":undefined}><input type="checkbox" aria-label={"Compare "+product.title} checked={checked} disabled={!checked&&selected.length>=3} onChange={()=>toggle(product)}/><span>Compare</span></label>
}
export function CompareTray(){
 const {selected,remove,clear}=useCompare(),{pathname}=useLocation();
 if(!selected.length||!(/^\/$|^\/products$|^\/product\/|^\/wishlist$/).test(pathname))return null;
 return <aside className="nx-compare-tray" aria-label="Compare tray"><div className="nx-tray-inner"><div className="nx-tray-title"><strong>Compare products</strong><small>{selected.length} of 3 selected</small></div><div className="nx-tray-items">{selected.map(p=><div className="nx-tray-item" key={p.id}><img src={p.thumbnail||p.images?.[0]} alt=""/><span>{p.title}</span><button onClick={()=>remove(p.id)} aria-label={"Remove "+p.title+" from comparison"}>×</button></div>)}{Array.from({length:3-selected.length},(_,i)=><div className="nx-tray-slot" key={i}>+</div>)}</div><div className="nx-tray-actions"><button className="clear-filters" onClick={clear}>Clear</button>{selected.length>=2?<Link to="/compare" className="primary-button">Compare ({selected.length}) →</Link>:<button className="primary-button" disabled>Select 2+</button>}</div></div></aside>;
}
export function ComparePage(){
 const {selected,add,remove,clear,hint}=useCompare();
 const [products,setProducts]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState(""),[different,setDifferent]=useState(false);
 useEffect(()=>{getAllProducts().then(setProducts).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[]);
 const chosen=useMemo(()=>selected.map(p=>products.find(x=>x.id===p.id)||p),[selected,products]);
 const options=products.filter(p=>!chosen.some(x=>x.id===p.id)&&p.title.toLowerCase().includes(query.toLowerCase()));
 const rows=[
 {label:"Price",value:p=>Math.round(getSalePrice(p)*PKR_PER_USD/10)*10,display:p=>formatPrice(getSalePrice(p)),best:"min"},
 {label:"Rating",value:p=>Number(Number(p.rating||0).toFixed(1)),display:p=>Number(p.rating||0).toFixed(1)+" / 5",best:"max"},
 {label:"Brand",value:p=>p.brand||"Not specified"},
 {label:"Category",value:p=>p.category?.replaceAll("-"," ")||"—"},
 {label:"Stock",value:p=>Number(p.stock||0),display:p=>p.stock>0?p.stock+" available":"Out of stock",best:"max"},
 {label:"Discount",value:p=>Math.round(p.discountPercentage||0),display:p=>Math.round(p.discountPercentage||0)+"%",best:"max"}
 ];
 const visibleRows=rows.filter(row=>!different||chosen.length<2||new Set(chosen.map(row.value)).size>1);
 return <section className="catalog-page nx-comparison-page"><div className="page-heading"><span className="eyebrow">THE SMARTER WAY TO SHOP</span><h1>Compare products</h1><p>Find your best match. Compare up to three products side by side.</p></div><div className="nx-compare-toolbar"><label className="nx-difference"><input type="checkbox" checked={different} onChange={e=>setDifferent(e.target.checked)}/> Show differences only</label><button className="clear-filters" onClick={clear} disabled={!chosen.length}>Clear all</button></div><div className="nx-compare-picker nx-panel"><label>Search to add products<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search product names" /></label><label>Add to comparison<select value="" disabled={loading||chosen.length>=3} onChange={e=>{add(products.find(p=>String(p.id)===e.target.value));setQuery("")}}><option value="">{loading?"Loading products...":chosen.length>=3?"Three products selected":"Choose a product..."}</option>{options.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label><span>{chosen.length}/3 selected</span></div>{(error||hint)&&<p role="alert" className="form-error">{error||hint}</p>}{!chosen.length?<div className="empty-state"><h2>Make a smarter choice</h2><p>Select products here or tick Compare on any product card.</p><Link to="/products" className="primary-button">Browse products</Link></div>:<div className="nx-comparison-scroll nx-panel"><table className="nx-comparison-table"><thead><tr><th scope="col">Product details</th>{chosen.map(p=><th scope="col" key={p.id}><div className="nx-compare-product"><button onClick={()=>remove(p.id)} aria-label={"Remove "+p.title}>×</button><img src={p.thumbnail||p.images?.[0]} alt={p.title}/><Link to={"/product/"+p.id}>{p.title}</Link><Link className="secondary-button" to={"/product/"+p.id}>View product</Link></div></th>)}</tr></thead><tbody>{visibleRows.map(row=>{const values=chosen.map(row.value),best=row.best&&chosen.length>1&&new Set(values).size>1?(row.best==="min"?Math.min(...values):Math.max(...values)):null;return <tr key={row.label}><th scope="row">{row.label}</th>{chosen.map(p=><td key={p.id} className={best!==null&&row.value(p)===best?"nx-best-value":""}>{row.display?row.display(p):row.value(p)}{best!==null&&row.value(p)===best&&<small>Best</small>}</td>)}</tr>})}</tbody></table>{!visibleRows.length&&<p className="nx-notice">All selected specifications match.</p>}</div>}</section>
}
