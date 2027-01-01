import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { backendRequest, signIn } from "../services/backend";
import { decorateProduct } from "../services/media";
import { getAllProducts, invalidateCatalogue } from "../services/api";
import { formatPrice, getSalePrice } from "../utils/formatPrice";

const PKR = new Intl.NumberFormat("en-PK", {style:"currency",currency:"PKR",maximumFractionDigits:0});

export function AccountPage({ user, ready, online, onAuth, onLogout }) {
  const [register,setRegister]=useState(false);
  const [form,setForm]=useState({name:"",email:"",password:""});
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function submit(event) {
    event.preventDefault(); setError(""); setBusy(true);
    try { onAuth(await signIn(register ? form : {email:form.email,password:form.password},register)); setForm({name:"",email:"",password:""}); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    setBusy(true); setError("");
    try { await onLogout(); } catch (err) {setError(err.message);}
    finally {setBusy(false);}
  }
  return <section className="catalog-page nx-account">
    <div className="page-heading"><span className="eyebrow">YOUR NEXCART</span><h1>{user ? "My account" : "Welcome to NexCart"}</h1><p>{user ? "Your account, saved items and demo orders." : "Sign in to save your cart, wishlist and orders across sessions."}</p></div>
    {!ready ? <div className="nx-panel">Connecting to NexCart...</div> : user ? <div className="nx-account-grid">
      <article className="nx-panel nx-profile"><div className="nx-avatar">{user.name.slice(0,1).toUpperCase()}</div><h2>{user.name}</h2><p>{user.email}</p><span className="nx-pill">{user.admin ? "Administrator" : "Customer"}</span><button className="secondary-button" onClick={logout} disabled={busy}>Sign out</button>{error && <p role="alert" className="form-error">{error}</p>}</article>
      <div className="nx-account-links"><Link className="nx-panel" to="/orders"><h3>My orders</h3><p>Review the status and details of your demo orders.</p><span className="text-link">View orders →</span></Link><Link className="nx-panel" to="/wishlist"><h3>My wishlist</h3><p>Keep track of products you love.</p><span className="text-link">View wishlist →</span></Link><Link className="nx-panel" to="/cart"><h3>My cart</h3><p>Continue where you left off.</p><span className="text-link">Open cart →</span></Link>{user.admin && <Link className="nx-panel" to="/admin"><h3>Store management</h3><p>Inventory, demo sales and order operations.</p><span className="text-link">Admin dashboard →</span></Link>}</div>
    </div> : <div className="nx-auth-layout">
      <div className="nx-auth-hero"><span className="eyebrow">SHOP SMARTER</span><h2>Make shopping your own.</h2><p>A persistent cart, a personal wishlist and all your demo orders in one place.</p><ul><li>Secure, password-protected account</li><li>Database-backed shopping activity</li><li>Simulated checkout — no actual payment</li></ul></div>
      <form className="nx-panel nx-auth-form" onSubmit={submit}><div className="nx-auth-tabs"><button type="button" className={!register?"selected":""} onClick={()=>{setRegister(false);setError("");}}>Sign in</button><button type="button" className={register?"selected":""} onClick={()=>{setRegister(true);setError("");}}>Create account</button></div>
      {!online && <p className="nx-notice">The local backend is not connected. Guest shopping still works, but start the full-stack server to use accounts.</p>}
      {register && <label>Full name<input name="name" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} required minLength={2} autoComplete="name"/></label>}
      <label>Email<input name="email" type="email" value={form.email} onChange={(e)=>setForm({...form,email:e.target.value})} required autoComplete="email"/></label>
      <label>Password<input name="password" type="password" value={form.password} onChange={(e)=>setForm({...form,password:e.target.value})} required minLength={register?10:1} maxLength={128} autoComplete={register?"new-password":"current-password"}/></label>
      {register && <small>Use at least 10 characters and don't reuse a real password for this demo.</small>}
      {error && <p role="alert" className="form-error">{error}</p>}
      <button type="submit" className="primary-button" disabled={busy || !online}>{busy?"Please wait...":register?"Create account":"Sign in"}</button>
      <Link to="/products" className="text-link">Continue as a guest</Link></form>
    </div>}
  </section>;
}

const blank={title:"",description:"",category:"",brand:"",price:"",discountPercentage:"0",stock:"0",thumbnail:"",active:true};
const statusOptions=["Demo order placed","Processing","Shipped","Delivered"];
export function AdminPage({user,ready}){
 const [items,setItems]=useState([]),[orders,setOrders]=useState([]),[query,setQuery]=useState("");
 const [entry,setEntry]=useState(blank),[editing,setEditing]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[tab,setTab]=useState("overview"),[loading,setLoading]=useState(true),[drawer,setDrawer]=useState(false);
 const dialog=useRef(null);
 const admin=Boolean(user?.admin);
 async function refresh(){const [p,o]=await Promise.all([backendRequest("/admin/products"),backendRequest("/admin/orders")]);setItems(p);setOrders(o);setLoading(false)}
 useEffect(()=>{if(admin)refresh().catch(err=>{setError(err.message);setLoading(false)})},[admin]);
 useEffect(()=>{if(drawer&&dialog.current&&!dialog.current.open)dialog.current.showModal();},[drawer]);
 const low=items.filter(p=>p.active&&p.stock<=5).sort((a,b)=>a.stock-b.stock);
 const filtered=(tab==="stock"?low:items).filter(p=>[p.title,p.category,p.brand].join(" ").toLowerCase().includes(query.toLowerCase()));
 const sales=orders.reduce((sum,o)=>sum+(o.totalPkr||o.total*280),0);
 function openProduct(p){setEditing(p?.id??null);setEntry(p?Object.fromEntries(Object.keys(blank).map(k=>[k,p[k]??blank[k]])):{...blank});setError("");setNotice("");setDrawer(true);}
 function closeDrawer(){if(busy)return;dialog.current?.close();setDrawer(false);setError("");}
 function changeTab(value){setTab(value);setQuery("");setError("");setNotice("")}
 async function save(e){e.preventDefault();setBusy(true);setError("");setNotice("");try{
 const payload={...entry,category:entry.category.trim().toLowerCase().replaceAll(" ","-"),price:Number(entry.price),stock:Number(entry.stock),discountPercentage:Number(entry.discountPercentage)};
 await backendRequest(editing?"/admin/products/"+editing:"/admin/products",{method:editing?"PUT":"POST",body:JSON.stringify(payload)});
 invalidateCatalogue();await refresh();setNotice(editing?"Product updated.":"Product created.");dialog.current?.close();setDrawer(false);
 }catch(err){setError(err.message)}finally{setBusy(false)}}
 async function setStatus(id,status){setError("");try{await backendRequest("/admin/orders/"+id,{method:"PATCH",body:JSON.stringify({status})});await refresh();setNotice("Order status updated.")}catch(err){setError(err.message)}}
 if(!ready)return <section className="catalog-page"><div className="nx-panel">Connecting...</div></section>;
 if(!admin)return <section className="catalog-page"><div className="empty-state"><h2>Admin access only</h2><p>Sign in using an administrator account to manage the local store.</p><Link className="primary-button" to="/account">Go to account</Link></div></section>;
 const nav=[["overview","Overview"],["products","Products"],["stock","Low stock"],["orders","Orders"]];
 function productTable(list){return <div className="nx-table-scroll"><table className="nx-table nx-admin-product-table"><thead><tr><th>Product</th><th>Stock</th><th>Price</th><th>Status</th><th><span className="nx-sr-only">Action</span></th></tr></thead><tbody>{list.map(p=><tr key={p.id}><td><div className="nx-admin-product"><img src={decorateProduct(p).thumbnail||decorateProduct(p).images?.[0]} alt=""/><div><strong>{p.title}</strong><small>{p.category}</small></div></div></td><td><span className={p.stock<=5?"nx-stock-pill low":"nx-stock-pill"}>{p.stock}</span></td><td>{formatPrice(p.price)}</td><td><span className="nx-status-pill">{p.active?"Active":"Hidden"}</span></td><td><button type="button" onClick={()=>openProduct(p)} className="clear-filters" aria-label={"Edit "+p.title}>Edit</button></td></tr>)}</tbody></table>{!list.length&&<p className="nx-admin-empty">No matching products.</p>}</div>}
 return <section className="nx-admin-workspace"><aside className="nx-admin-sidebar"><span className="nx-sidebar-kicker">WORKSPACE</span><nav aria-label="Admin navigation">{nav.map(([id,label])=><button key={id} className={tab===id?"active":""} aria-current={tab===id?"page":undefined} onClick={()=>changeTab(id)}><span className="nx-admin-nav-dot"/>{label}{id==="stock"&&<small>{low.length}</small>}</button>)}</nav><div className="nx-sidebar-note"><strong>Store administration</strong><span>Demo environment</span></div></aside><div className="nx-admin-content"><div className="nx-admin-page-head"><div><span className="eyebrow">NEXCART CONTROL CENTRE</span><h1>{tab==="overview"?"Store overview":tab==="products"?"Product management":tab==="stock"?"Low-stock inventory":"Order management"}</h1><p>{tab==="overview"?"Monitor store performance and inventory.":tab==="products"?"Add, edit and manage catalogue products.":tab==="stock"?"Products with five or fewer units remaining.":"Update and monitor simulated order fulfilment."}</p></div>{tab!=="orders"&&<button className="primary-button" onClick={()=>openProduct(null)}>+ Add product</button>}</div>{!drawer&&error&&<p role="alert" className="form-error">{error}</p>}{notice&&<p role="status" className="nx-notice">{notice}</p>}
 {loading?<div className="nx-panel">Loading dashboard...</div>:tab==="overview"?<><div className="nx-metrics">{[["Active products",items.filter(p=>p.active).length],["Low stock",low.length],["Demo orders",orders.length],["Simulated sales",PKR.format(sales)]].map(([label,value])=><article className="nx-panel" key={label}><small>{label}</small><strong>{value}</strong></article>)}</div><div className="nx-panel nx-bars"><h2>Order status overview</h2>{statusOptions.map(s=>{let count=orders.filter(o=>o.status===s).length;return <div key={s}><span>{s}</span><div className="nx-bar-track"><i style={{width:(orders.length?100*count/orders.length:0)+"%"}}/></div><strong>{count}</strong></div>})}</div><article className="nx-panel"><div className="nx-panel-heading"><h2>Low-stock alert</h2><button className="secondary-button" onClick={()=>changeTab("stock")}>View all</button></div>{productTable(low.slice(0,6))}</article></>:tab==="orders"?<article className="nx-panel"><h2>Demo orders</h2>{!orders.length?<p className="nx-admin-empty">No demo orders yet.</p>:<div className="nx-table-scroll"><table className="nx-table"><thead><tr><th>Order</th><th>Items</th><th>Total</th><th>Demo status</th></tr></thead><tbody>{orders.map(o=><tr key={o.id}><td><strong>{o.id}</strong><small>{new Date(o.createdAt).toLocaleDateString()}</small></td><td>{o.items.reduce((sum,i)=>sum+i.quantity,0)}</td><td>{PKR.format(o.totalPkr||o.total*280)}</td><td><select aria-label={"Status for "+o.id} value={o.status} onChange={e=>setStatus(o.id,e.target.value)}>{statusOptions.map(s=><option key={s}>{s}</option>)}</select></td></tr>)}</tbody></table></div>}</article>:<article className="nx-panel"><div className="nx-panel-heading"><h2>{tab==="stock"?"Low-stock products":"Catalogue"}</h2><span className="nx-status-pill">{filtered.length} products</span></div><input className="nx-admin-search" type="search" placeholder="Search products..." aria-label="Search admin products" value={query} onChange={e=>setQuery(e.target.value)}/>{productTable(filtered)}</article>}
 </div>{drawer&&<dialog className="nx-product-drawer" ref={dialog} onCancel={e=>{e.preventDefault();closeDrawer()}} aria-labelledby="drawer-title"><form className="nx-admin-form" onSubmit={save}><div className="nx-drawer-heading"><div><span className="eyebrow">PRODUCT EDITOR</span><h2 id="drawer-title">{editing?"Edit product":"Add product"}</h2></div><button type="button" onClick={closeDrawer} aria-label="Close product editor" disabled={busy}>×</button></div>{error&&<p className="form-error" role="alert">{error}</p>}<label>Product name<input autoFocus value={entry.title} required minLength={2} maxLength={160} onChange={e=>setEntry({...entry,title:e.target.value})}/></label><label>Description<textarea value={entry.description} required minLength={5} rows={4} onChange={e=>setEntry({...entry,description:e.target.value})}/></label><label>Category<input value={entry.category} required onChange={e=>setEntry({...entry,category:e.target.value})}/></label><label>Brand<input value={entry.brand} onChange={e=>setEntry({...entry,brand:e.target.value})}/></label><label>Price (USD demo source)<input type="number" step="0.01" min="0.01" required value={entry.price} onChange={e=>setEntry({...entry,price:e.target.value})}/></label><label>Discount %<input type="number" step="0.01" min="0" max="90" value={entry.discountPercentage} onChange={e=>setEntry({...entry,discountPercentage:e.target.value})}/></label><label>Stock<input type="number" min="0" required value={entry.stock} onChange={e=>setEntry({...entry,stock:e.target.value})}/></label><label>HTTPS image URL<input type="url" value={entry.thumbnail} onChange={e=>setEntry({...entry,thumbnail:e.target.value})}/></label><label className="nx-check"><input type="checkbox" checked={entry.active} onChange={e=>setEntry({...entry,active:e.target.checked})}/>Visible in catalogue</label><div className="nx-drawer-actions"><button type="button" className="secondary-button" onClick={closeDrawer} disabled={busy}>Cancel</button><button className="primary-button" type="submit" disabled={busy}>{busy?"Saving...":"Save product"}</button></div></form></dialog>}</section>
}
