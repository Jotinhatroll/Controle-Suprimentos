import React, { useEffect, useState } from 'react';
import { supabase, hasSupabase } from './supabase';
import { Boxes, LayoutDashboard, Package, Wrench, MapPin, FileBarChart, Users, Search, Plus, Bell, LogOut, ArrowUpRight, ArrowRightLeft, CheckCircle2, AlertTriangle, X, Save, RefreshCw } from 'lucide-react';
import importedAssets from './data/patrimonio_praca_marista.json';

const demo = importedAssets;
const money = n => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const initialEquipmentForm = {
 patrimonio:'', nome:'', descricao:'', detalhe:'', descricaoEtiqueta:'', referencia1:'', referencia2:'',
 marca:'', grupo:'MATERIAL PARA PROTEÇÕES COLETIVAS', unidade:'Unidade', checklist:'FVM - 19 - METAIS',
 categoria:'Ferramenta', codigoBarras:'', ca:'', obra:'Almoxarifado central', setor:'',
 centroCusto:'', responsavel:'', valor:'', condicao:'Boa', ativo:true, controladoPorItem:false,
 retiradaUnica:false
};

function readLocalData(key, fallback) {
 try {
  const saved = localStorage.getItem(key);
  return saved ? JSON.parse(saved) : fallback;
 } catch (error) {
  console.error(`Não foi possível carregar ${key} do armazenamento local.`, error);
  return fallback;
 }
}

const statusLabels = {
  disponivel: 'Disponível',
  em_obra: 'Em obra',
  em_manutencao: 'Em manutenção',
  baixado: 'Baixado'
};

export default function App() {
 const [page,setPage]=useState('Visão geral');
 const [equipmentView,setEquipmentView]=useState('Produtos');
 const [items,setItems]=useState(()=>readLocalData('patrimonio-equipment',demo));
 const [movements,setMovements]=useState(()=>readLocalData('patrimonio-movements',[]));
 const [requests,setRequests]=useState([
  {id:'SOL-001',equipment:'Esmerilhadeira Bosch • BB - 17',origin:'SPE 030',description:'Equipamento apresentando ruído anormal.',date:'16/12/2026',status:'Aguardando suprimentos'},
  {id:'SOL-002',equipment:'Soprador térmico Vonder • BB-259',origin:'Obra 02',description:'Avaliação de funcionamento.',date:'15/12/2026',status:'Em análise'}
 ]);
 const [search,setSearch]=useState('');
 const [modal,setModal]=useState('');
 const [form,setForm]=useState(initialEquipmentForm);
 const [movementForm,setMovementForm]=useState({type:'Transferência',destination:'',notes:''});
 const [notice,setNotice]=useState('');
 const [user,setUser]=useState(null);
 const [profiles,setProfiles]=useState([]);
 const [login,setLogin]=useState({email:'',password:''});
 const [sessionChecked,setSessionChecked]=useState(!hasSupabase);
 const [selected,setSelected]=useState(null);

 useEffect(() => {
  if (hasSupabase) return;
  try {
   localStorage.setItem('patrimonio-equipment', JSON.stringify(items));
   localStorage.setItem('patrimonio-movements', JSON.stringify(movements));
  } catch (error) {
   console.error('Não foi possível salvar os dados demonstrativos neste navegador.', error);
   setNotice('Não foi possível salvar os dados neste navegador. Verifique o espaço disponível.');
  }
 }, [items,movements]);

 useEffect(() => {
  if (!hasSupabase) return;
  supabase.auth.getSession().then(({data}) => {
   setUser(data.session?.user || null);
   setSessionChecked(true);
  });
  const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
   setUser(session?.user || null);
  });
  return () => subscription.unsubscribe();
 }, []);

 useEffect(() => {
  if (hasSupabase && user) {
   loadEquipment();
   loadRequests();
   loadMovements();
   loadProfiles();
  }
 }, [user]);

 async function loadEquipment() {
  const { data, error } = await supabase
   .from('equipment')
   .select('*, jobs(name), responsible:profiles!equipment_responsible_profile_id_fkey(full_name)')
   .order('created_at', { ascending: false });
  if (error) {
   setNotice(error.message);
   return;
  }
  if (data) {
   setItems(data.map(x => ({
    id: x.id,
    patrimonio: x.asset_tag || x.serial_number || '',
    nome: x.name,
    categoria: x.category || 'Não informado',
    marca: x.brand || '',
    obra: x.jobs?.name || x.purchase_location || 'Não definida',
    jobId: x.current_job_id || null,
    setor: x.sector || '',
    centroCusto: x.cost_center || '',
    responsavel: x.responsible?.full_name || '',
    status: statusLabels[x.status] || 'Cadastrado',
    condicao: x.condition || 'Não avaliada',
    observacao: x.notes || '',
    valor: Number(x.purchase_value || 0),
    manutencoes: 0,
    custo: 0
   })));
  }
 }

 async function loadMovements() {
  const { data, error } = await supabase.from('equipment_movements')
   .select('*, equipment(name, asset_tag, serial_number)')
   .order('movement_date', { ascending: false });
  if (error) {
   setNotice(error.message);
   return;
  }
  if (data) setMovements(data.map(m => ({
   id:m.id,
   equipmentId:m.equipment_id,
   equipmentName:m.equipment?.name || 'Bem',
   type:m.movement_type || m.reason || 'Movimentação',
   origin:m.from_location || '—',
   destination:m.to_location || '—',
   notes:m.notes || '',
   date:m.movement_date
  })));
 }

 async function loadProfiles() {
  const { data, error } = await supabase.from('profiles').select('id, full_name').order('full_name');
  if (error) {
   setNotice(error.message);
   return;
  }
  setProfiles(data || []);
 }

 async function loadRequests() {
  const { data, error } = await supabase
   .from('maintenance_requests')
   .select('*, equipment(name, asset_tag, serial_number), jobs(name)')
   .order('requested_at', { ascending: false });
  if (error) return;
  if (data) {
   setRequests(data.map(r => ({
    id: r.id,
    equipment: r.equipment?.name || 'Equipamento não identificado',
    origin: r.jobs?.name || 'Local não informado',
    description: r.description,
    date: r.requested_at ? new Date(r.requested_at).toLocaleDateString('pt-BR') : '',
    status: r.status === 'aprovada' ? 'Aprovada' : r.status === 'reprovada' ? 'Reprovada' : r.status === 'em_analise' ? 'Em análise' : 'Aguardando suprimentos'
   })));
  }
 }

 async function signIn(e) {
  e.preventDefault();
  const { data, error } = await supabase.auth.signInWithPassword(login);
  if (error) setNotice(error.message);
  else setUser(data.user);
 }

 async function signOut() {
  await supabase.auth.signOut();
  setUser(null);
 }

 async function findOrCreateJob(name) {
  const cleanName = name.trim();
  if (!cleanName) return null;
  const { data: existing, error: lookupError } = await supabase.from('jobs').select('id').ilike('name', cleanName).limit(1).maybeSingle();
  if (lookupError) throw lookupError;
  if (existing) return existing.id;
  const { data, error } = await supabase.from('jobs')
   .insert({ code:cleanName.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').toUpperCase(), name:cleanName })
   .select('id').single();
  if (error) throw error;
  return data.id;
 }

 async function addEquipment(e) {
  e.preventDefault();
  if (hasSupabase && user) {
   let jobId;
   try { jobId = await findOrCreateJob(form.obra); }
   catch (error) { setNotice(error.message); return; }
   const payload = {
    asset_tag: form.patrimonio || null,
    name: form.nome,
    category: form.categoria,
    current_job_id: jobId,
    sector: form.setor || null,
    cost_center: form.centroCusto || null,
    responsible_profile_id: form.responsavel || null,
    purchase_value: Number(form.valor || 0),
    condition: form.condicao,
    status: 'disponivel',
    brand: form.marca || null,
    notes: [form.descricao, form.detalhe, form.descricaoEtiqueta, form.referencia1, form.referencia2, form.grupo, form.unidade, form.checklist, form.codigoBarras, form.ca].filter(Boolean).join('\n'),
    created_by: user.id
   };
   const { error } = await supabase.from('equipment').insert(payload);
   if (error) { setNotice(error.message); return; }
   await loadEquipment();
  } else {
   setItems(v => [{
    id:'EQ-'+String(v.length+1).padStart(4,'0'),
    patrimonio:form.patrimonio,
    nome:form.nome,
    categoria:form.categoria,
    descricao:form.descricao,
    detalhe:form.detalhe,
    descricaoEtiqueta:form.descricaoEtiqueta,
    referencia1:form.referencia1,
    referencia2:form.referencia2,
    marca:form.marca,
    grupo:form.grupo,
    unidade:form.unidade,
    checklist:form.checklist,
    codigoBarras:form.codigoBarras,
    ca:form.ca,
    ativo:form.ativo,
    controladoPorItem:form.controladoPorItem,
    retiradaUnica:form.retiradaUnica,
    obra:form.obra,
    setor:form.setor,
    centroCusto:form.centroCusto,
    responsavel:form.responsavel,
    status:'Disponível',
    condicao:form.condicao,
    valor:Number(form.valor||0),
    manutencoes:0,
    custo:0
   }, ...v]);
  }
  setModal('');
  setForm(initialEquipmentForm);
  setNotice('Equipamento cadastrado.');
 }

 async function recordMovement(e) {
  e.preventDefault();
  const item = selected;
  if (!item) return;
  const destination = movementForm.destination.trim();
  if (['Transferência','Empréstimo','Devolução'].includes(movementForm.type) && !destination) {
   setNotice('Informe o destino da movimentação.');
   return;
  }
  const statusByType = {
   'Transferência':'em_obra',
   'Empréstimo':'em_obra',
   'Devolução':'disponivel',
   'Manutenção':'em_manutencao',
   'Baixa':'baixado'
  };
  const nextStatus = statusByType[movementForm.type];
  if (hasSupabase && user) {
   let destinationJobId = null;
   try {
    if (destination) destinationJobId = await findOrCreateJob(destination);
    const { error } = await supabase.rpc('record_equipment_movement', {
     p_equipment_id:item.id,
     p_to_job_id:destinationJobId,
     p_movement_type:movementForm.type,
     p_new_status:nextStatus,
     p_notes:movementForm.notes.trim() || null
    });
    if (error) throw error;
    await Promise.all([loadEquipment(),loadMovements()]);
    setSelected(current=>current?{
     ...current,
     obra:destination||current.obra,
     status:statusLabels[nextStatus]
    }:current);
   } catch (error) {
    setNotice(error.message);
    return;
   }
  } else {
   const nextStatusLabel = statusLabels[nextStatus];
   const movement = {
    id:`MOV-${Date.now()}`,
    equipmentId:item.id,
    equipmentName:item.nome,
    type:movementForm.type,
    origin:item.obra || '—',
    destination:destination || (movementForm.type==='Manutenção'?'Manutenção':'—'),
    notes:movementForm.notes.trim(),
    date:new Date().toISOString()
   };
   setItems(current=>current.map(asset=>asset.id===item.id?{
    ...asset,
    obra:destination || asset.obra,
    status:nextStatusLabel,
    jobId:null
   }:asset));
   setMovements(current=>[movement,...current]);
   setSelected(current=>current?{...current,obra:destination||current.obra,status:nextStatusLabel}:current);
  }
  setModal('');
  setMovementForm({type:'Transferência',destination:'',notes:''});
  setNotice('Movimentação registrada e incluída no histórico.');
 }

 async function decide(id,status) {
  if (hasSupabase && user) {
   const supabaseStatus = status === 'Aprovada' ? 'aprovada' : 'reprovada';
   const { error } = await supabase.from('maintenance_requests').update({
    status: supabaseStatus,
    reviewed_by: user.id,
    reviewed_at: new Date().toISOString()
   }).eq('id', id);
   if (error) { setNotice(error.message); return; }
   await loadRequests();
  } else {
   setRequests(v => v.map(r => r.id === id ? {...r,status} : r));
  }
  setNotice(status === 'Aprovada' ? 'Solicitação aprovada pelo Suprimentos.' : 'Solicitação reprovada pelo Suprimentos.');
 }

 const filtered=items.filter(x=>[x.patrimonio,x.nome,x.obra,x.status].join(' ').toLowerCase().includes(search.toLowerCase()));
 const total=items.length, maintenance=items.filter(x=>x.status==='Em manutenção').length, noTag=items.filter(x=>!x.patrimonio).length, costs=items.reduce((a,x)=>a+(Number(x.custo)||0),0);
 const productItems=buildProductRows(items,movements);
 const filteredProducts=productItems.filter(product=>[product.nome,product.categoria,product.patrimonio,product.obra].join(' ').toLowerCase().includes(search.toLowerCase()));
 const nav=[['Visão geral',LayoutDashboard],['Patrimônio',Package],['Localização',MapPin],['Movimentações',ArrowRightLeft],['Manutenções',Wrench],['Relatórios',FileBarChart],['Usuários',Users]];
 if(!sessionChecked)return <div className="loading">Carregando sistema...</div>;
 if(hasSupabase&&!user)return <div className="login"><div className="login-card"><div className="brand-mark"><Boxes/></div><p className="eyebrow">DEPARTAMENTO DE SUPRIMENTOS</p><h1>Gestão Patrimonial</h1><p className="muted">Entre com seu usuário corporativo.</p><form onSubmit={signIn}><label>E-mail<input type="email" required value={login.email} onChange={e=>setLogin({...login,email:e.target.value})}/></label><label>Senha<input type="password" required value={login.password} onChange={e=>setLogin({...login,password:e.target.value})}/></label><button className="primary full">Entrar</button></form>{notice&&<p className="notice">{notice}</p>}</div></div>;
 return <div className="app"><aside className="sidebar"><div className="brand"><div className="brand-mark"><Boxes size={22}/></div><div><b>SUPRIMENTOS</b><small>GESTÃO PATRIMONIAL</small></div></div><div className="nav-label">MENU PRINCIPAL</div><nav>{nav.map(([name,Icon])=><button key={name} className={page===name?'nav-item active':'nav-item'} onClick={()=>setPage(name)}><Icon size={18}/>{name}</button>)}</nav><div className="sidebar-bottom"><div className="user-mini"><div className="avatar">S</div><div><b>{user?.email||'Equipe Suprimentos'}</b><small>{hasSupabase?'Usuário conectado':'Modo demonstração'}</small></div></div>{hasSupabase&&<button className="nav-item" onClick={signOut}><LogOut size={17}/> Sair</button>}</div></aside><main className="main"><header className="topbar"><div><span className="crumb">Suprimentos</span><span className="slash">/</span><b>{page}</b></div><div className="top-actions"><span className="connection"><i/> {hasSupabase?'Conectado':'Demonstração'}</span><button className="icon-btn" title="Notificações"><Bell size={18}/></button></div></header> <div className="content"><div className="page-heading"><div><p className="eyebrow">CONTROLE E INTELIGÊNCIA</p><h1>{page}</h1><p className="muted">{page==='Visão geral'?'Acompanhe o patrimônio e as movimentações.':'Consulte e gerencie as informações do departamento.'}</p></div>{['Visão geral','Patrimônio'].includes(page)&&<button className="primary" onClick={()=>setModal('equipment')}><Plus size={17}/> Novo bem</button>}</div>
 {page==='Visão geral'&&<OverviewDashboard items={items} requests={requests} movements={movements} costs={costs} onSelect={setSelected} setPage={setPage} decide={decide}/>}
 {page==='Patrimônio'&&<section className="panel inventory-panel"><div className="panel-head"><div><h3>Ferramentas e bens</h3><p>Resumo por produto ou cadastro individual por plaqueta.</p></div><div className="view-toggle"><button className={equipmentView==='Produtos'?'active':''} onClick={()=>setEquipmentView('Produtos')}>Produtos</button><button className={equipmentView==='Bens'?'active':''} onClick={()=>setEquipmentView('Bens')}>Bens individuais</button></div></div><div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Buscar produto, patrimônio ou localização..." value={search} onChange={e=>setSearch(e.target.value)}/></div><button className="secondary" onClick={()=>setSearch('')}><RefreshCw size={15}/> Limpar</button></div>{equipmentView==='Produtos'?<ProductTable items={filteredProducts} onSelect={setSelected}/>:<EquipmentTable items={filtered} onSelect={setSelected}/>}<p className="muted note">Estoque e movimentações aparecem quando os dados correspondentes estão registrados.</p></section>}
 {page==='Localização'&&<section className="panel"><div className="panel-head"><div><h3>Localização dos equipamentos</h3><p>Visão atual por obra ou almoxarifado</p></div></div><EquipmentTable items={items} onSelect={setSelected}/></section>}
 {page==='Movimentações'&&<section className="panel"><div className="panel-head"><div><h3>Histórico de movimentações</h3><p>Transferências, empréstimos, devoluções, manutenções e baixas.</p></div></div><MovementTable movements={movements}/></section>}
 {page==='Manutenções'&&<section className="panel"><div className="panel-head"><div><h3>Fila de solicitações</h3><p>Somente Suprimentos pode aprovar ou reprovar.</p></div></div>{requests.map(r=><div className="request wide" key={r.id}><div className="request-top"><b>{r.id} — {r.equipment}</b><span className="pill amber">{r.status}</span></div><p>{r.description}</p><small>{r.origin} • {r.date}</small>{r.status==='Aguardando suprimentos'&&<div className="request-actions"><button className="approve" onClick={()=>decide(r.id,'Aprovada')}><CheckCircle2 size={14}/> Aprovar</button><button className="reject" onClick={()=>decide(r.id,'Reprovada')}>Reprovar</button></div>}</div>)}</section>}
 {page==='Relatórios'&&<section className="panel"><div className="panel-head"><div><h3>Resumo patrimonial</h3><p>Indicadores calculados com os registros disponíveis.</p></div></div><div className="report-grid"><div><small>Quantidade cadastrada</small><b>{total}</b></div><div><small>Sem identificação</small><b>{noTag}</b></div><div><small>Em manutenção</small><b>{maintenance}</b></div><div><small>Custo registrado</small><b>{money(costs)}</b></div></div><p className="muted note">Exportação Excel/PDF e filtros avançados serão implementados na próxima etapa.</p></section>}
 {page==='Usuários'&&<section className="panel"><div className="panel-head"><div><h3>Perfis e permissões</h3><p>Modelo inicial de acesso.</p></div></div><div className="permissions"><p><b>Administrador</b><span>Gerencia usuários e configurações.</span></p><p><b>Suprimentos</b><span>Gerencia patrimônio e aprova/reprova manutenções.</span></p><p><b>Obra</b><span>Consulta equipamentos e abre solicitações de manutenção.</span></p><p><b>Consulta</b><span>Visualiza informações autorizadas.</span></p></div><p className="muted note">A aplicação de permissões reais é controlada pelo banco de dados (RLS), não apenas pela interface.</p></section>}
 </div></main>
 {modal==='equipment'&&<div className="overlay"><form className="modal product-modal" onSubmit={addEquipment}>
  <div className="product-modal-title"><h2>Produto</h2><button type="button" className="icon-btn" onClick={()=>setModal('')}><X size={18}/></button></div>
  <div className="product-form">
   <div className="product-form-columns">
    <div>
     <label>Nome<input required value={form.nome} onChange={e=>setForm({...form,nome:e.target.value})} placeholder="Nome do produto"/></label>
     <label>Detalhe<input value={form.detalhe} onChange={e=>setForm({...form,detalhe:e.target.value})} placeholder="Ex.: 70 X 100 MM - 4 METROS"/></label>
     <div className="form-row">
      <label>Descrição Etiqueta<input value={form.descricaoEtiqueta} onChange={e=>setForm({...form,descricaoEtiqueta:e.target.value})}/></label>
      <label>Referência 1<input value={form.referencia1} onChange={e=>setForm({...form,referencia1:e.target.value})}/></label>
      <label>Referência 2<input value={form.referencia2} onChange={e=>setForm({...form,referencia2:e.target.value})}/></label>
     </div>
     <div className="form-row product-grid-4">
      <label>Marca<input value={form.marca} onChange={e=>setForm({...form,marca:e.target.value})}/></label>
      <label>Grupo<input value={form.grupo} onChange={e=>setForm({...form,grupo:e.target.value})}/></label>
      <label>Unidade<select value={form.unidade} onChange={e=>setForm({...form,unidade:e.target.value})}><option>Unidade</option><option>Metro</option><option>Pacote</option><option>Caixa</option><option>Conjunto</option></select></label>
      <label>Checklist<input value={form.checklist} onChange={e=>setForm({...form,checklist:e.target.value})}/></label>
     </div>
     <div className="form-row product-grid-3">
      <label>Tipo de Produto<select value={form.categoria} onChange={e=>setForm({...form,categoria:e.target.value})}><option>Ferramenta</option><option>Máquina</option><option>Equipamento</option><option>Ferramenta elétrica</option><option>Informática</option><option>Mobiliário</option><option>Outro</option></select></label>
      <label>Código de Barras (Patrimônio)<input value={form.codigoBarras} onChange={e=>setForm({...form,codigoBarras:e.target.value})} placeholder="Gerar"/></label>
      <label>C.A.<input value={form.ca} onChange={e=>setForm({...form,ca:e.target.value})}/></label>
     </div>
    </div>
    <div className="product-description">
     <label>Descrição<textarea rows="5" value={form.descricao} onChange={e=>setForm({...form,descricao:e.target.value})}/></label>
    </div>
   </div>
   <div className="product-options">
    <label className="check-label"><input type="checkbox" checked={form.ativo} onChange={e=>setForm({...form,ativo:e.target.checked})}/> Ativo</label>
    <label className="check-label"><input type="checkbox" checked={form.controladoPorItem} onChange={e=>setForm({...form,controladoPorItem:e.target.checked})}/> Controlado por item</label>
    <label className="check-label"><input type="checkbox" checked={form.retiradaUnica} onChange={e=>setForm({...form,retiradaUnica:e.target.checked})}/> Retirada única <span title="Retirada única">ⓘ</span></label>
   </div>
   <h3 className="product-images-title">Imagens</h3>
   <label className="product-image-drop">
    <input type="file" accept="image/*" hidden/>
    <span className="product-image-empty">Nenhuma imagem selecionada</span>
   </label>
   <div className="form-row product-extra-fields">
    <label>Código / plaqueta<input value={form.patrimonio} onChange={e=>setForm({...form,patrimonio:e.target.value})} placeholder="Ex.: BB-001"/></label>
    <label>Obra / localização<input required value={form.obra} onChange={e=>setForm({...form,obra:e.target.value})}/></label>
    <label>Valor de aquisição<input type="number" min="0" step="0.01" value={form.valor} onChange={e=>setForm({...form,valor:e.target.value})}/></label>
   </div>
  </div>
  <div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal('')}>Cancelar</button><button className="primary"><Save size={16}/> Salvar bem</button></div>
 </form></div>}
 {selected&&<div className="overlay" onClick={()=>setSelected(null)}><div className="modal detail" onClick={e=>e.stopPropagation()}><div className="modal-head"><div><p className="eyebrow">FICHA PATRIMONIAL</p><h2>{selected.nome}</h2></div><button className="icon-btn" onClick={()=>setSelected(null)}><X/></button></div><div className="detail-grid"><div><small>Código / plaqueta</small><b>{selected.patrimonio||'Sem identificação'}</b></div><div><small>Identificador interno</small><b>{selected.id}</b></div><div><small>Localização</small><b>{selected.obra}</b></div><div><small>Setor</small><b>{selected.setor||'—'}</b></div><div><small>Centro de custo</small><b>{selected.centroCusto||'—'}</b></div><div><small>Responsável</small><b>{selected.responsavel||'—'}</b></div><div><small>Situação</small><b>{selected.status}</b></div><div><small>Estado de conservação</small><b>{selected.condicao||'—'}</b></div><div><small>Valor de aquisição</small><b>{money(selected.valor)}</b></div></div><div className="modal-actions"><button className="secondary" onClick={()=>setModal('movement')}>Registrar movimentação</button></div><h3 className="history-title">Histórico deste bem</h3><MovementTable movements={movements.filter(m=>m.equipmentId===selected.id)} emptyMessage="Nenhuma movimentação registrada."/></div></div>}
 {modal==='movement'&&selected&&<div className="overlay"><form className="modal" onSubmit={recordMovement}><div className="modal-head"><div><h2>Registrar movimentação</h2><p>{selected.nome} • {selected.patrimonio||'Sem plaqueta'}</p></div><button type="button" className="icon-btn" onClick={()=>setModal('')}><X/></button></div><label>Tipo de movimentação<select value={movementForm.type} onChange={e=>setMovementForm({...movementForm,type:e.target.value})}><option>Transferência</option><option>Empréstimo</option><option>Devolução</option><option>Manutenção</option><option>Baixa</option></select></label>{movementForm.type!=='Baixa'&&<label>{movementForm.type==='Manutenção'?'Local da manutenção':'Destino'}{['Transferência','Empréstimo','Devolução'].includes(movementForm.type)&&<span className="required-mark"> *</span>}<input required={['Transferência','Empréstimo','Devolução'].includes(movementForm.type)} value={movementForm.destination} onChange={e=>setMovementForm({...movementForm,destination:e.target.value})} placeholder="Obra, setor ou almoxarifado"/></label>}<label>Observações<textarea rows="3" value={movementForm.notes} onChange={e=>setMovementForm({...movementForm,notes:e.target.value})} placeholder="Motivo, prazo ou detalhes adicionais"/></label><div className="modal-actions"><button type="button" className="secondary" onClick={()=>setModal('')}>Cancelar</button><button className="primary"><Save size={16}/> Registrar</button></div></form></div>}
 {notice&&<div className="toast" onClick={()=>setNotice('')}>{notice} <X size={14}/></div>}
 </div>
}
function EquipmentTable({items,onSelect}){return <div className="table-wrap"><table><thead><tr><th>Patrimônio</th><th>Equipamento</th><th>Localização</th><th>Situação</th><th>Observação da planilha</th></tr></thead><tbody>{items.map(x=><tr key={x.id} onClick={()=>onSelect(x)}><td><b>{x.patrimonio||<span className="missing">Não identificado</span>}</b></td><td>{x.nome}<small>{x.marca ? x.marca+' • ' : ''}{x.categoria}</small></td><td>{x.obra}</td><td><span className="pill">{x.status}</span></td><td>{x.observacao || x.condicao || '—'}</td></tr>)}</tbody></table>{items.length===0&&<div className="empty">Nenhum equipamento encontrado.</div>}</div>}

function buildProductRows(items,movements) {
 const groups=new Map();
 items.forEach(item=>{
  const group=groups.get(item.nome)||[];
  group.push(item);
  groups.set(item.nome,group);
 });
 return [...groups.entries()].map(([,group])=>{
  const statusOf=item=>String(item.status||'').toLowerCase();
  const knownStatuses=['disponível','disponivel','em obra','em_obra','em manutenção','em_manutencao','baixado'];
  const inventoryIsKnown=group.every(item=>knownStatuses.includes(statusOf(item)));
  const itemMovements=movements.filter(movement=>group.some(item=>item.id===movement.equipmentId));
  const latestMovement=itemMovements.sort((a,b)=>new Date(b.date)-new Date(a.date))[0];
  return {
   ...group[0],
   total:group.length,
   active:group.some(item=>statusOf(item)!=='baixado'),
   inUse:group.filter(item=>['em obra','em_obra'].includes(statusOf(item))).length,
   inStock:group.filter(item=>['disponível','disponivel'].includes(statusOf(item))).length,
   inventoryIsKnown,
   latestMovement:latestMovement?.date||null
  };
 }).sort((a,b)=>a.nome.localeCompare(b.nome,'pt-BR'));
}

function ProductTable({items,onSelect}) {
 const dateLabel=date=>date?new Date(date).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}):'—';
 return <div className="table-wrap product-table-wrap"><table className="product-table"><thead><tr><th>Produto</th><th>Total</th><th>Ativo</th><th>Em Uso</th><th>No Estoque</th><th>Última Movimentação</th><th>Tipo</th></tr></thead><tbody>
  {items.map(item=><tr key={item.nome} onClick={()=>onSelect(item)}><td className="product-name">{item.nome}</td><td>{item.total}</td><td><span className={`product-active ${item.active?'is-active':'is-inactive'}`}>{item.active?'sim':'não'}</span></td><td>{item.inventoryIsKnown?item.inUse:'—'}</td><td>{item.inventoryIsKnown?item.inStock:'—'}</td><td>{dateLabel(item.latestMovement)}</td><td><span className="product-type">{item.categoria||'Patrimônio'}</span></td></tr>)}
  </tbody></table>{items.length===0&&<div className="empty">Nenhum produto encontrado.</div>}</div>;
}

function MovementTable({movements,emptyMessage='Nenhuma movimentação registrada.'}) {
 const typeClass=type=>type==='Baixa'?'pill red':type==='Manutenção'?'pill amber':'pill green';
 return <div className="table-wrap"><table className="movement-table"><thead><tr><th>Data</th><th>Bem</th><th>Tipo</th><th>Origem</th><th>Destino</th><th>Observações</th></tr></thead><tbody>
  {movements.map(movement=><tr key={movement.id}><td>{new Date(movement.date).toLocaleString('pt-BR')}</td><td>{movement.equipmentName||movement.equipmentId}</td><td><span className={typeClass(movement.type)}>{movement.type}</span></td><td>{movement.origin}</td><td>{movement.destination}</td><td>{movement.notes||'—'}</td></tr>)}
  </tbody></table>{movements.length===0&&<div className="empty">{emptyMessage}</div>}</div>;
}

function OverviewDashboard({items,requests,movements,costs,onSelect,setPage,decide}) {
 const total=items.length;
 const inUse=items.filter(item=>item.status==='Em obra').length;
 const maintenance=items.filter(item=>item.status==='Em manutenção').length;
 const noTag=items.filter(item=>!item.patrimonio).length;
 const locationCounts=new Map();
 items.forEach(item=>locationCounts.set(item.obra||'Não definida',(locationCounts.get(item.obra||'Não definida')||0)+1));
 const locations=[...locationCounts.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5);
 const maxLocationCount=Math.max(...locations.map(([,count])=>count),1);
 const latestMovements=[...movements].sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,5);

 return <>
  <div className="dashboard-stats">
   <DashboardStat icon={Package} label="Patrimônio cadastrado" value={total} tone="blue"/>
   <DashboardStat icon={CheckCircle2} label="Em uso" value={inUse} tone="green"/>
   <DashboardStat icon={Wrench} label="Em manutenção" value={maintenance} tone="amber"/>
   <DashboardStat icon={AlertTriangle} label="Sem patrimônio" value={noTag} tone="purple"/>
  </div>
  <div className="dashboard-grid first-row">
   <section className="panel overview-panel">
    <div className="panel-head"><div><h3>Patrimônio recente</h3><p>Últimos bens cadastrados</p></div><button className="text-btn" onClick={()=>setPage('Patrimônio')}>Ver todos <ArrowUpRight size={14}/></button></div>
    <EquipmentTable items={items.slice(0,5)} onSelect={onSelect}/>
   </section>
   <section className="panel overview-panel maintenance-panel">
    <div className="panel-head"><div><h3>Solicitações de manutenção</h3><p>Acompanhe e revise as solicitações</p></div><button className="text-btn" onClick={()=>setPage('Manutenções')}>Ver todas <ArrowUpRight size={14}/></button></div>
    <div className="maintenance-list">
     {requests.slice(0,3).map(request=><div className="request" key={request.id}>
      <div className="request-top"><b>{request.id}</b><span className={request.status==='Aprovada'?'pill green':request.status==='Reprovada'?'pill red':'pill amber'}>{request.status}</span></div>
      <strong>{request.equipment}</strong><p>{request.description}</p><small>{request.origin} • {request.date}</small>
      {request.status==='Aguardando suprimentos'&&<div className="request-actions"><button className="approve" onClick={()=>decide(request.id,'Aprovada')}><CheckCircle2 size={14}/> Aprovar</button><button className="reject" onClick={()=>decide(request.id,'Reprovada')}>Reprovar</button></div>}
     </div>)}
     {requests.length===0&&<div className="empty">Nenhuma solicitação registrada.</div>}
    </div>
   </section>
  </div>
  <div className="dashboard-grid second-row">
   <section className="panel overview-panel">
    <div className="panel-head"><div><h3>Patrimônio por localização</h3><p>Distribuição atual dos bens</p></div></div>
    <div className="dashboard-bars">{locations.map(([location,count])=><div className="dashboard-bar-row" key={location}><span>{location}</span><div><i style={{width:`${Math.round(count/maxLocationCount*100)}%`}}/></div><b>{count}</b></div>)}</div>
    {locations.length===0&&<div className="empty">Nenhum equipamento cadastrado.</div>}
   </section>
   <section className="panel overview-panel">
    <div className="panel-head"><div><h3>Últimas movimentações</h3><p>Transferências e alterações recentes</p></div><button className="text-btn" onClick={()=>setPage('Movimentações')}>Ver todas <ArrowUpRight size={14}/></button></div>
    <MovementTable movements={latestMovements} emptyMessage="Nenhuma movimentação registrada."/>
   </section>
   <section className="panel overview-panel cost-panel">
    <div className="panel-head"><div><h3>Custos de manutenção</h3><p>Total registrado</p></div></div>
    <strong className="dashboard-cost">{money(costs)}</strong>
    <p className="muted">O valor considera somente custos lançados no sistema.</p>
   </section>
  </div>
 </>;
}

function DashboardStat({icon:Icon,label,value,tone}) {
 return <div className="dashboard-stat"><div className={'dashboard-stat-icon '+tone}><Icon size={22}/></div><div className="dashboard-stat-copy"><strong>{value}</strong><span>{label}</span></div></div>;
}
