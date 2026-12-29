// Telas do dinheiro (antes o site Meu Financeiro). O app.js carrega este arquivo na primeira vez que a área Dinheiro abre
const {useState,useMemo,useEffect,useRef}=React;

const waitFb=()=>new Promise(res=>{if(window._fbReady)return res();window.addEventListener("fbready",res,{once:true});});
const loadAll=async()=>{await waitFb();return window._fbLoad?window._fbLoad():null;};
// Compara conteúdo, sem ligar para a ordem dos campos
const igual=(a,b)=>{
  if(Object.is(a,b))return true;
  if(!a||!b||typeof a!=="object"||typeof b!=="object"||Array.isArray(a)!==Array.isArray(b))return false;
  if(Array.isArray(a))return a.length===b.length&&a.every((x,i)=>igual(x,b[i]));
  return[...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>igual(a[k],b[k]));
};
const porId=l=>{const n={},m=new Map();(Array.isArray(l)?l:[]).forEach(x=>{const k=String(x.id);n[k]=(n[k]||0)+1;m.set(k+"#"+n[k],x);});return m;};
const ehLista=l=>Array.isArray(l)&&l.every(x=>x&&x.id!==undefined);
const ehObj=o=>!!o&&typeof o==="object"&&!Array.isArray(o);
// Junta o que mudou aqui com o que mudou em outro aparelho, a partir da última versão em comum.
// Mesmo item mudado nos dois: vale o daqui. Apagado de um lado e editado do outro: fica o editado.
const juntar3=(base,aqui,la)=>{
  if(igual(aqui,base))return la;
  if(igual(la,base)||igual(aqui,la))return aqui;
  const unir=(mb,ma,ml)=>{const r=[];
    ml.forEach((x,k)=>{if(ma.has(k))r.push([k,juntar3(mb.get(k),ma.get(k),x)]);else if(!mb.has(k)||!igual(x,mb.get(k)))r.push([k,x]);});
    ma.forEach((x,k)=>{if(!ml.has(k)&&(!mb.has(k)||!igual(x,mb.get(k))))r.push([k,x]);});
    return r;};
  if(ehLista(aqui)&&ehLista(la))return unir(ehLista(base)?porId(base):new Map(),porId(aqui),porId(la)).map(x=>x[1]);
  if(ehObj(aqui)&&ehObj(la)&&!("valor" in aqui)){const m=o=>new Map(Object.entries(ehObj(o)?o:{}).filter(x=>x[1]!==undefined));return Object.fromEntries(unir(m(base),m(aqui),m(la)));}
  return aqui;
};
// Decide o que gravar: campo que sumiu da nuvem (versão antiga do dashboard) não conta como apagado
const juntarNuvem=(base,aqui)=>nuvem=>{
  if(!nuvem)return{dados:aqui,gravar:true};
  const dados=juntar3(base||{},aqui,{...(base||{}),...nuvem});
  return{dados,gravar:!igual(dados,nuvem)};
};
const syncAll=async(base,aqui)=>{await waitFb();return window._fbSync(juntarNuvem(base,aqui));};
const LSKEY=/[?&]demo\b/.test(location.search)?"financeiro_demo":"financeiro_backup_v1";
const hasData=(d)=>!!(d&&((d.extrato&&d.extrato.length)||(d.fatura&&d.fatura.length)||(d.bancos&&d.bancos.length)||(d.cartoes&&d.cartoes.length)||(d.orcData&&Object.keys(d.orcData).length)));
const loadLocal=()=>{try{const r=localStorage.getItem(LSKEY);return r?JSON.parse(r):null;}catch(e){return null;}};
const saveLocal=(d)=>{try{localStorage.setItem(LSKEY,JSON.stringify(d));}catch(e){}};

const C={bg:"#FBF6F7",surface:"#FFFFFF",surfaceAlt:"#FCF8F9",border:"#EEE2E6",borderLight:"#F6EEF1",accent:"#B23E64",accentLight:"#E3B3C3",accentPale:"#FAEBF0",green:"#1B7564",greenPale:"#E6F3EF",red:"#B3372F",redPale:"#FBEBE9",yellow:"#8A5A12",yellowPale:"#FBF1DF",purple:"#6E4F9E",purplePale:"#F7F3FB",text:"#2E2126",textMid:"#5F4D54",muted:"#7E6870",white:"#FFFFFF"};
const MONTHS=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const BANKS=["Nubank","Itaú","Bradesco","Santander","C6 Bank","Inter","Sicredi","Caixa","BB","XP","Outro"];
const BANK_COLORS={Nubank:"#820AD1",Itaú:"#EC7000","C6 Bank":"#555555",Inter:"#FF6600",Bradesco:"#CC092F",Santander:"#EC0000",Sicredi:"#00925A",Caixa:"#005CA9",BB:"#E8A800",XP:"#222222",Outro:"#D96B8A"};

// ID especial para transferências — nunca entra em resumos de gasto
const CAT_TRANSF="__transferencia__";

const fmt=v=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(v||0);
const fmtNum=v=>new Intl.NumberFormat("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2}).format(v||0);
// Aceita "1.234,56", "1234,56", "1234.56", "-89,9", "R$ 50" etc.
const parseNum=(s)=>{
  if(typeof s==="number")return isNaN(s)?0:s;
  if(s===null||s===undefined)return 0;
  let t=String(s).replace(/\s/g,"").replace(/R\$/gi,"");
  if(!t)return 0;
  const neg=t.indexOf("-")>=0;
  t=t.replace(/-/g,"");
  if(t.indexOf(",")>=0){ t=t.replace(/\./g,"").replace(/,/g,"."); }
  else{
    const p=t.split(".");
    // "1.234.567" ou "1.234" (3 dígitos depois do ponto) = separador de milhar
    if(p.length>2)t=p.join("");
    else if(p.length===2&&p[1].length===3&&p[0].length>0)t=p.join("");
  }
  const n=parseFloat(t);
  if(isNaN(n))return 0;
  return neg?-n:n;
};
// Campo de valor amigável: teclado numérico no celular, aceita vírgula ou ponto,
// mostra formatado quando não está sendo editado e seleciona tudo ao tocar.
const MoneyInput=({value,onCommit,zeroVazio,placeholder,inputStyle={},selectOnFocus=true})=>{
  const[foco,setFoco]=React.useState(false);
  const[txt,setTxt]=React.useState("");
  const num=typeof value==="number"?value:parseNum(value);
  const display=foco?txt:((zeroVazio&&!num)?"":fmtNum(num));
  return(<input
    type="text" inputMode="decimal" enterKeyHint="done" autoComplete="off"
    value={display}
    placeholder={placeholder!==undefined?placeholder:"0,00"}
    onFocus={e=>{
      setTxt(num?String(num).replace(".",","):"");
      setFoco(true);
      if(selectOnFocus){const el=e.target;setTimeout(()=>{try{el.select();}catch(_){}},0);}
    }}
    onChange={e=>{
      let v=e.target.value.replace(/[^0-9.,-]/g,"");
      setTxt(v);
      onCommit(parseNum(v));
    }}
    onBlur={()=>setFoco(false)}
    onKeyDown={e=>{if(e.key==="Enter"){e.target.blur();}}}
    style={{fontVariantNumeric:"tabular-nums",fontWeight:600,outline:"none",...inputStyle}}
  />);
};
const fmtDate=d=>{if(!d)return"";return new Date(d+"T12:00:00").toLocaleDateString("pt-BR");};
// Ciclo de um mês: do dia 15 ao dia 14 do mês seguinte (os dois dias incluídos)
const getCiclo=(mi,year)=>({start:new Date(year,mi,15,12),end:new Date(year,mi+1,14,12)});
// A qual ciclo pertence uma data "AAAA-MM-DD": até o dia 14 ainda é o ciclo do mês anterior
const cicloDaData=(ds)=>{
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(ds||"");
  if(!m)return null;
  const y=Number(m[1]),mi=Number(m[2])-1;
  if(Number(m[3])>=15)return{mi,ano:y};
  return mi===0?{mi:11,ano:y-1}:{mi:mi-1,ano:y};
};
const cicloAtual=(hoje=new Date())=>cicloDaData(`${hoje.getFullYear()}-${String(hoje.getMonth()+1).padStart(2,"0")}-${String(hoje.getDate()).padStart(2,"0")}`);
const dateInCiclo=(ds,mi,year)=>{const c=cicloDaData(ds);return!!c&&c.mi===mi&&c.ano===year;};
const refCiclo=(mi,ano)=>ano*12+mi;
// Anos do seletor: os que têm dados, o do ciclo em andamento e o seguinte
const anosDisponiveis=(extrato,orc,hoje)=>{
  const at=cicloAtual(hoje).ano,set=new Set([at,at+1]);
  extrato.forEach(e=>{const c=cicloDaData(e.data);if(c&&c.ano>=2000&&c.ano<=2100)set.add(c.ano);});
  Object.keys(orc).forEach(k=>{const a=Number(k.split("_")[1]);if(orc[k]&&a>=2000&&a<=2100)set.add(a);});
  return[...set].sort((a,b)=>a-b);
};
// Remove transferências dos cálculos de gasto/receita
const semTransf=list=>list.filter(e=>e.categoriaId!==CAT_TRANSF);

// ── Planejamento do orçamento (cálculos) ──
const keyOrc=(mi,ano,cid,sid)=>`${mi}_${ano}_${cid}${sid?`__${sid}`:""}`;
// Uma linha por subcategoria + a linha "sem subcategoria" (sid vazio) de cada categoria
const linhasOrc=(categorias)=>categorias.flatMap(c=>[{c,sid:""},...(c.subcategorias||[]).map(x=>({c,sid:x.id}))]);
const valoresDoPrevisto=(orc,categorias,mi,ano)=>linhasOrc(categorias).map(l=>({...l,valor:orc[keyOrc(mi,ano,l.c.id,l.sid)]||0}));
// Média por mês: total do período ÷ nº de meses escolhidos (gastos esporádicos ficam diluídos)
const valoresDaMedia=(extrato,categorias,meses,ano)=>{
  const tot={};
  semTransf(extrato).forEach(e=>{
    const ci=cicloDaData(e.data);
    if(!ci||ci.ano!==ano||!meses.includes(ci.mi))return;
    const cat=categorias.find(c=>c.id===e.categoriaId);
    if(!cat)return;
    const sid=(cat.subcategorias||[]).some(x=>x.id===e.subcategoriaId)?e.subcategoriaId:"";
    const k=cat.id+"|"+sid;tot[k]=(tot[k]||0)+Math.abs(e.valor||0);
  });
  return linhasOrc(categorias).map(l=>({...l,valor:meses.length?Math.round((tot[l.c.id+"|"+l.sid]||0)/meses.length*100)/100:0}));
};
// Monta as mudanças sem aplicar. Sem "substituir", só preenche o que está vazio.
const montarPlano=(valores,orc,meses,ano,substituir)=>{
  const mudancas={};let mantidos=0,trocados=0;
  meses.forEach(mi=>valores.forEach(({c,sid,valor})=>{
    const k=keyOrc(mi,ano,c.id,sid),atual=orc[k]||0;
    if(atual===valor)return;
    if(atual&&!substituir){mantidos++;return;}
    if(atual)trocados++;
    mudancas[k]=valor;
  }));
  return{mudancas,mantidos,trocados};
};

// Parser CSV
const parseCSVLines=(raw)=>{
  const anoAtual=new Date().getFullYear();
  const lines=raw.trim().split("\n").filter(Boolean);
  const countChar=(s,c)=>(s.match(new RegExp("\\"+c,"g"))||[]).length;
  const semis=lines.map(l=>countChar(l,";"));
  const avgSemi=semis.reduce((a,b)=>a+b,0)/lines.length;
  const hasDotDecimal=lines.some(l=>/\d\.\d{2}(,|$|\r)/.test(l));
  const commas=lines.map(l=>countChar(l,","));
  const avgComma=commas.reduce((a,b)=>a+b,0)/lines.length;
  const sep=(avgSemi>=1)?";":(hasDotDecimal&&avgComma>=1)?",":";";
  const parseVal=(s)=>{if(!s||!s.trim())return null;s=s.trim().replace(/^R\$\s*/,"");if(/\d,\d{2}$/.test(s))return parseFloat(s.replace(/\./g,"").replace(",","."));return parseFloat(s.replace(/,/g,""));};
  const isDate=(s)=>/^\d{1,2}\/\d{1,2}(\/\d{2,4})?$/.test(s)||/^\d{4}-\d{2}-\d{2}$/.test(s);
  const toIso=(s)=>{if(/^\d{4}-\d{2}-\d{2}$/.test(s))return s;const p=s.split("/");if(p.length===3){const y=p[2].length===2?"20"+p[2]:p[2];return`${y}-${p[1].padStart(2,"0")}-${p[0].padStart(2,"0")}`;}if(p.length===2){const m=parseInt(p[1]),mesAtual=new Date().getMonth()+1;const y=m>mesAtual?anoAtual-1:anoAtual;return`${y}-${p[1].padStart(2,"0")}-${p[0].padStart(2,"0")}`;}return null;};
  return lines.map(line=>{
    const cols=line.split(sep).map(c=>c.trim().replace(/^"|"$/g,""));
    let data="",descricao="",valor=0;
    for(const c of cols){if(isDate(c)){const iso=toIso(c);if(iso){data=iso;break;}}}
    const numCols=cols.map((c,i)=>({i,v:parseVal(c)})).filter(x=>x.v!==null&&!isNaN(x.v));
    if(numCols.length>0){valor=numCols[numCols.length-1].v;}
    const valorIdx=numCols.length>0?numCols[numCols.length-1].i:-1;
    const desc=cols.filter((c,i)=>!isDate(c)&&i!==valorIdx&&c.length>1);
    descricao=desc.sort((a,b)=>b.length-a.length)[0]||"";
    return data?{id:Date.now()+Math.random(),data,descricao,valor,categoriaId:"",subcategoriaId:"",bancoId:"",transferenciaParaId:""}:null;
  }).filter(Boolean);
};

const FIN={fontVariantNumeric:"tabular-nums"};
const Card=({children,style={}})=><section className="card" style={style}>{children}</section>;
const Badge=({color,bg,children})=><span style={{display:"inline-block",padding:"2px 9px",borderRadius:99,fontSize:12,fontWeight:600,background:bg||color+"1A",color,whiteSpace:"nowrap"}}>{children}</span>;
const STitle=({children,right})=><div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"18px 20px 12px"}}><h2 style={{fontSize:16,fontWeight:700}}>{children}</h2>{right&&<span>{right}</span>}</div>;
const ProgressBar=({value,max,color,semTeto})=>{const pct=max>0?(value/max)*100:0;return<div className="meter" style={{height:8}}><i className={pct>100&&!semTeto?"over":""} style={{width:`${Math.min(Math.max(pct,0),100)}%`,background:pct>100&&!semTeto?undefined:color}}/></div>;};
const Btn=({children,onClick,variant="primary",style={},disabled,type="button"})=>{const vs={primary:{background:C.accent,color:"#fff",border:`1px solid ${C.accent}`},ghost:{background:C.surface,color:C.textMid,border:`1px solid ${C.border}`},success:{background:C.accent,color:"#fff",border:`1px solid ${C.accent}`},soft:{background:C.accentPale,color:C.accent,border:`1px solid ${C.accentPale}`},danger:{background:C.redPale,color:C.red,border:`1px solid ${C.redPale}`}};return<button type={type} onClick={onClick} disabled={disabled} style={{padding:"9px 15px",borderRadius:10,fontSize:14,fontWeight:600,opacity:disabled?0.5:1,display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,minHeight:40,...vs[variant],...style}}>{children}</button>;};
const LBL={fontSize:13,color:C.textMid,fontWeight:600};
const CAMPO={background:C.surface,border:`1px solid ${C.border}`,borderRadius:10,color:C.text,padding:"9px 12px",fontSize:14,width:"100%",minWidth:0};
const Inp=({label,value,onChange,type="text",placeholder,style={}})=>(<label style={{display:"flex",flexDirection:"column",gap:5,...style}}>{label&&<span style={LBL}>{label}</span>}<input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} style={CAMPO}/></label>);
const Sel=({label,value,onChange,options,placeholder,style={}})=>(<label style={{display:"flex",flexDirection:"column",gap:5,...style}}>{label&&<span style={LBL}>{label}</span>}<select value={value} onChange={e=>onChange(e.target.value)} style={{...CAMPO,cursor:"pointer"}}>{placeholder&&<option value="">{placeholder}</option>}{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>);

const ICONES={
  inicio:"M3 11.5 12 4l9 7.5M5.5 10v10h13V10",mensal:"M4 5h16v15H4zM4 10h16M9 3v4M15 3v4",extrato:"M5 6h14M5 12h14M5 18h9",
  cartao:"M3 6h18v12H3zM3 10.5h18",anual:"M5 20V11M12 20V4M19 20v-6",
  cadastro:"M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5",sair:"M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  invest:"M4 17l5-6 4 4 7-9M15 6h5v5",
  esq:"M15 5l-7 7 7 7",dir:"M9 5l7 7-7 7",fechar:"M6 6l12 12M18 6L6 18",baixo:"M6 9l6 6 6-6",
};
const Icone=({n,t=20,className})=><svg className={className} width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONES[n]}/></svg>;
const Stat=({label,value,sub,cls=""})=><div className="stat"><span>{label}</span><strong className={"num "+cls}>{value}</strong>{sub&&<small>{sub}</small>}</div>;
// Setas de mês: atravessam a virada do ano
const PassoMes=({mes,ano,ir})=>{const p=d=>{const r=ano*12+mes+d;ir(((r%12)+12)%12,Math.floor(r/12));};return(<div className="step"><button className="icon" aria-label="Mês anterior" onClick={()=>p(-1)}><Icone n="esq"/></button><b>{MONTHS[mes]} {ano}</b><button className="icon" aria-label="Próximo mês" onClick={()=>p(1)}><Icone n="dir"/></button></div>);};
function Janela({titulo,onClose,children,larga}){
  const ref=useRef(null);
  useEffect(()=>{const d=ref.current;d.showModal();return()=>{if(d.open)d.close();};},[]);
  return(<dialog ref={ref} aria-label={titulo} onCancel={e=>{e.preventDefault();onClose();}} onMouseDown={e=>{if(e.target===ref.current)onClose();}}>
    <div className={"dlg"+(larga?" larga":"")}><div className="dlg-h"><h2>{titulo}</h2><button className="icon" aria-label="Fechar" onClick={onClose}><Icone n="fechar"/></button></div>{children}</div>
  </dialog>);
}
const BotaoExcluir=({onClick,texto="Excluir"})=>{const[c,setC]=useState(false);return<Btn variant="danger" onClick={()=>c?onClick():setC(true)}>{c?"Confirmar exclusão":texto}</Btn>;};
const nomeCat=(categorias,e)=>{if(e.categoriaId===CAT_TRANSF)return"Transferência";const c=categorias.find(x=>x.id===e.categoriaId);if(!c)return"";const s=(c.subcategorias||[]).find(x=>x.id===e.subcategoriaId);return s?`${c.nome} · ${s.nome}`:c.nome;};
const semAcento=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
// Barras horizontais de categoria; o traço escuro marca o previsto
function BarrasCat({itens,comPrevisto}){
  const max=Math.max(...itens.map(i=>Math.max(i.real,i.prev||0)),1);
  return(<div className="bars">{itens.map(i=>(<div className="barrow" key={i.id} title={comPrevisto?`${i.nome}: gasto ${fmt(i.real)}, previsto ${fmt(i.prev)}`:`${i.nome}: ${fmt(i.real)}`}>
    <span className="nm">{i.nome}</span><span className="vl num">{fmt(i.real)}{comPrevisto&&i.prev>0&&<small> de {fmt(i.prev)}</small>}</span>
    <div className="track"><i style={{width:`${i.real/max*100}%`}}/>{comPrevisto&&i.prev>0&&<u style={{left:`calc(${i.prev/max*100}% - 2px)`}}/>}</div>
  </div>))}</div>);
}
// Junta as menores em "Outras" para a lista não ficar longa
const comOutras=(itens,n)=>{if(itens.length<=n)return itens;const r=itens.slice(n-1);return[...itens.slice(0,n-1),{id:"__outras",nome:`Outras (${r.length})`,real:r.reduce((s,i)=>s+i.real,0),prev:r.reduce((s,i)=>s+(i.prev||0),0)}];};
// Números do mês, usados no Início e no Mensal (só extrato, sem transferências)
// Investimento não é gasto: vira um tipo próprio, com resgate (entrada) abatendo do aporte (saída).
const resumoMes=(extrato,categorias,orc,mi,ano,invId)=>{
  const l=semTransf(extrato).filter(e=>dateInCiclo(e.data,mi,ano));
  const cats=categorias.map(c=>({id:c.id,nome:c.nome,tipo:c.id===invId?"invest":c.tipo,real:l.filter(e=>e.categoriaId===c.id).reduce((s,e)=>s+(c.id===invId?-e.valor:Math.abs(e.valor)),0),
    prev:(orc[keyOrc(mi,ano,c.id)]||0)+(c.subcategorias||[]).reduce((s,x)=>s+(orc[keyOrc(mi,ano,c.id,x.id)]||0),0)}));
  const t=(tp,k)=>cats.filter(c=>c.tipo===tp).reduce((s,c)=>s+c[k],0);
  return{lanc:l,cats,recReal:t("receita","real"),recPrev:t("receita","prev"),despReal:t("despesa","real"),despPrev:t("despesa","prev"),invReal:t("invest","real"),invPrev:t("invest","prev"),semCat:l.filter(e=>!categorias.some(c=>c.id===e.categoriaId))};
};
// Abre o pagamento da fatura (extrato) nas categorias das compras (aba Cartão) do mesmo mês.
// O total continua sendo o que saiu da conta: as compras só redistribuem esse valor.
// Abre apenas os cartões cuja fatura cabe no que foi pago; o que não tem compra cadastrada fica em "sem".
const catCartao=categorias=>categorias.find(c=>c.tipo==="despesa"&&semAcento(c.nome).trim().startsWith("cartao"));
const abrirFatura=(extrato,fatura,categorias,mi,ano,invId)=>{
  const cc=catCartao(categorias);if(!cc)return null;
  const abs=l=>l.reduce((s,e)=>s+Math.abs(e.valor||0),0);
  const pago=abs(extrato.filter(e=>e.categoriaId===cc.id&&dateInCiclo(e.data,mi,ano)));
  if(!(pago>0))return null;
  const por={};fatura.forEach(e=>{if(e.mes_fatura===mi&&e.ano_fatura===ano)(por[e.cartaoId]=por[e.cartaoId]||[]).push(e);});
  const grupos=Object.values(por).slice(0,12);let soma=0,itens=[];
  for(let m=1;m<1<<grupos.length;m++){const l=grupos.filter((_,i)=>m>>i&1).flat(),t=abs(l);if(t<=pago+1&&t>soma){soma=t;itens=l;}}
  if(!itens.length)return null;
  const dist={};let sem=0;
  itens.forEach(e=>{const c=categorias.find(x=>x.id===e.categoriaId),v=Math.abs(e.valor||0);if(!c||c.tipo!=="despesa"||c.id===cc.id||c.id===invId)sem+=v;else dist[c.id]=(dist[c.id]||0)+v;});
  const resto=pago-soma,maior=Object.keys(dist).sort((a,b)=>dist[b]-dist[a])[0];
  if(Math.abs(resto)<1&&maior)dist[maior]+=resto;else sem+=resto; // diferença de centavos não vira linha própria
  return{ccId:cc.id,pago,dist,sem:Math.abs(sem)<.005?0:sem};
};
const comFatura=(cats,ab)=>ab?cats.map(c=>c.id===ab.ccId?{...c,nome:"Cartão sem detalhe",real:c.real-ab.pago+ab.sem}:{...c,real:c.real+(ab.dist[c.id]||0)}):cats;
const VerFatura=({aberta,set})=>(<div className="seg">{[[true,"Fatura aberta"],[false,"Em bloco"]].map(([v,l])=><button key={l} aria-pressed={aberta===v} onClick={()=>set(v)}>{l}</button>)}</div>);

// Categoria + subcategoria; quem usa zera a subcategoria ao trocar a categoria
const CatSelect=({catId,subId,onCat,onSub,categorias,tipoFiltro,ocultaTransf})=>{
  const subs=(categorias.find(c=>c.id===catId)||{}).subcategorias||[];
  const grupos=[["despesa","Despesas"],["receita","Receitas"]].filter(([t])=>!tipoFiltro||t===tipoFiltro);
  return(<span style={{display:"flex",gap:8,flexWrap:"wrap"}}>
    <select aria-label="Categoria" className="field" value={catId} onChange={e=>onCat(e.target.value)} style={{maxWidth:"100%",...(catId?{}:{borderColor:C.accentLight,color:C.accent,fontWeight:600})}}>
      <option value="">Escolher categoria</option>
      {!ocultaTransf&&<option value={CAT_TRANSF}>Transferência entre contas</option>}
      {grupos.map(([t,l])=><optgroup key={t} label={l}>{categorias.filter(c=>c.tipo===t).map(c=><option key={c.id} value={c.id}>{c.nome}</option>)}</optgroup>)}
    </select>
    {subs.length>0&&<select aria-label="Subcategoria" className="field" value={subId||""} onChange={e=>onSub(e.target.value)} style={{maxWidth:"100%"}}><option value="">Sem subcategoria</option>{subs.map(x=><option key={x.id} value={x.id}>{x.nome}</option>)}</select>}
  </span>);
};

const Valor=({v})=><span className={"val num "+(v>0?"rec":"")}>{v>0?"+ ":v<0?"− ":""}{fmt(Math.abs(v||0))}</span>;

// ── INÍCIO — resumo do mês ───────────────────────────────────────────────────
// Livre de verdade: o que há nas contas, mais o que ainda vai entrar, menos o que ainda vai sair.
// "Ainda vai" é o previsto que falta em cada categoria; a que já passou do previsto não devolve nada.
const calcLivre=(r,saldo)=>{
  const falta=f=>r.cats.filter(f).map(c=>({id:c.id,nome:c.nome,v:Math.round((c.prev-c.real)*100)/100})).filter(c=>c.v>0).sort((a,b)=>b.v-a.v);
  const sair=falta(c=>c.tipo!=="receita"),entrar=falta(c=>c.tipo==="receita"),soma=l=>l.reduce((s,c)=>s+c.v,0);
  return{sair,entrar,livre:Math.round((saldo+soma(entrar)-soma(sair))*100)/100};
};

// Conta de reserva: dinheiro com destino certo, não entra na soma das contas.
// Vale a escolha feita no Cadastro; sem escolha, contas com nome "Reserva..." ficam fora.
const ehReserva=b=>typeof b.foraDoTotal==="boolean"?b.foraDoTotal:/^\s*reserva/i.test(b.nome||"");

function TabInicio({extrato,fatura,categorias,cartoes,orc,mesSel,ano,irPara,saldoTotal,temReserva,setTab,invId}){
  const[aberta,setAberta]=useState(true);
  const r=resumoMes(extrato,categorias,orc,mesSel,ano,invId),ab=abrirFatura(extrato,fatura,categorias,mesSel,ano,invId);
  const sobra=r.recReal-r.despReal-r.invReal;
  const{start,end}=getCiclo(mesSel,ano);
  const at=cicloAtual(),ehAtual=at.mi===mesSel&&at.ano===ano;
  const dias=ehAtual?Math.max(1,Math.round((end-new Date().setHours(12,0,0,0))/864e5)+1):0;
  const resta=r.despPrev-r.despReal,pct=r.despPrev>0?r.despReal/r.despPrev*100:0;
  const lv=ehAtual&&r.despPrev>0?calcLivre(r,saldoTotal):null;
  const desp=comOutras((aberta?comFatura(r.cats,ab):r.cats).filter(c=>c.tipo==="despesa"&&(c.real>0||c.prev>0)).sort((a,b)=>b.real-a.real||b.prev-a.prev),8);
  const fats=[0,1,2].map(d=>{
    const ref=ano*12+mesSel+d,m=ref%12,a=Math.floor(ref/12);
    const l=fatura.filter(e=>e.mes_fatura===m&&e.ano_fatura===a),soma=x=>x.reduce((s,e)=>s+Math.abs(e.valor),0);
    return{m,total:soma(l),porCartao:cartoes.map(c=>({nome:c.nome,v:soma(l.filter(e=>e.cartaoId===c.id))})).filter(x=>x.v>0)};
  });
  const maxF=Math.max(...fats.map(f=>f.total),1);
  const ult=r.lanc.slice().sort((a,b)=>a.data<b.data?1:-1).slice(0,5);
  const semExt=extrato.filter(e=>!e.categoriaId).length,semFat=fatura.filter(e=>!e.categoriaId).length,sem=semExt+semFat;
  return(<>
    <div className="head"><PassoMes mes={mesSel} ano={ano} ir={irPara}/><p>Ciclo de {start.toLocaleDateString("pt-BR")} a {end.toLocaleDateString("pt-BR")}</p></div>
    {sem>0&&<div className="note"><span>{sem} lançamento{sem>1?"s":""} sem categoria. {sem>1?"Eles não entram":"Ele não entra"} nos gastos por categoria.</span><button className="link" onClick={()=>setTab(semExt?"extrato":"cartao","semcat")}>Categorizar</button></div>}
    <section className="card hero">
      {lv?<div>
        <span className="muted">{lv.livre>=0?"Livre de verdade":"Vai faltar até o fim do ciclo"}</span>
        <div className={"big num "+(lv.livre<0?"neg":"")}>{fmt(Math.abs(lv.livre))}</div>
        <p className="muted">{lv.livre>0?"para gastos fora do plano, ":"se tudo sair como planejado, "}até {end.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"})}</p>
        <ul className="livre">
          <li><span>Na conta hoje</span><b className="num">{fmt(saldoTotal)}</b></li>
          {lv.entrar.map(c=><li key={c.id}><span>{c.nome}, a receber</span><b className="num">+ {fmt(c.v)}</b></li>)}
          {lv.sair.map(c=><li key={c.id}><span>{c.nome}, ainda vai sair</span><b className="num">− {fmt(c.v)}</b></li>)}
        </ul>
      </div>:r.despPrev>0?<div>
        <span className="muted">{resta>=0?"Ainda pode gastar":"Passou do previsto em"}</span>
        <div className={"big num "+(resta<0?"neg":"")}>{fmt(Math.abs(resta))}</div>
        <p className="muted">{ehAtual&&resta>0?`${dias>1?`Faltam ${dias} dias`:"Último dia"} do ciclo: ${fmt(resta/dias)} por dia`:`${Math.round(pct)}% do previsto usado`}</p>
      </div>:<div>
        <span className="muted">Gasto no mês</span>
        <div className="big num">{fmt(r.despReal)}</div>
        <p className="muted">Este mês ainda não tem previsto. <button className="link" onClick={()=>setTab("mensal","planejar")}>Planejar orçamento</button></p>
      </div>}
      <div className="hero-r">
        {r.despPrev>0&&<div style={{marginBottom:18}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:7,gap:10}}><span className="muted">Gasto <b className="num" style={{color:C.text}}>{fmt(r.despReal)}</b></span><span className="muted">Previsto <b className="num" style={{color:C.text}}>{fmt(r.despPrev)}</b></span></div>
          <div className="meter"><i className={pct>100?"over":""} style={{width:`${Math.min(pct,100)}%`}}/></div>
          {lv&&<p className="muted" style={{fontSize:13,marginTop:7}}>{resta>=0?`Faltam ${fmt(resta)} para o limite do orçamento`:`Passou ${fmt(-resta)} do limite do orçamento`}</p>}
        </div>}
        <div className="stats" style={{gridTemplateColumns:"1fr 1fr"}}>
          <Stat label="Receitas" value={fmt(r.recReal)} sub={r.recPrev>0?`de ${fmt(r.recPrev)} previstos`:null}/>
          <Stat label="Investido" value={fmt(r.invReal)} sub={r.invPrev>0?`de ${fmt(r.invPrev)} previstos`:"guardado no mês"}/>
          <Stat label={sobra>=0?"Sobrou":"Faltou"} value={fmt(Math.abs(sobra))} cls={sobra<0?"neg":""} sub="depois de gastar e investir"/>
          <Stat label="Saldo nas contas" value={fmt(saldoTotal)} cls={saldoTotal<0?"neg":""} sub={temReserva?"hoje, sem contar reservas":"hoje, em todas as contas"}/>
        </div>
      </div>
    </section>
    <div className="two">
      <Card>
        <div className="card-h"><h2>Gastos por categoria</h2>{ab&&<VerFatura aberta={aberta} set={setAberta}/>}{!(ab&&aberta)&&desp.some(d=>d.prev>0)&&<div className="key"><span><i style={{background:"var(--desp)"}}/>Gasto</span><span><u/>Previsto</span></div>}</div>
        {ab&&aberta&&<p className="muted" style={{fontSize:13,marginBottom:14}}>As compras do cartão estão somadas em cada categoria. Para comparar com o previsto, escolha "Em bloco".</p>}
        {desp.length?<BarrasCat itens={desp} comPrevisto={!(ab&&aberta)}/>:<div className="empty">Nenhum gasto lançado neste ciclo.</div>}
      </Card>
      <div className="col">
        <Card>
          <div className="card-h"><h2>Faturas do cartão</h2><button className="link" onClick={()=>setTab("cartao")}>Ver cartões</button></div>
          <div className="bars">{fats.map(f=>(<div className="barrow" key={f.m}>
            <span className="nm">{MONTHS[f.m]}</span><span className="vl num">{fmt(f.total)}</span>
            <div className="track"><i style={{width:`${f.total/maxF*100}%`}}/></div>
            {f.porCartao.length>1&&<small className="muted num" style={{gridColumn:"1/-1",whiteSpace:"normal"}}>{f.porCartao.map(x=>`${x.nome} ${fmt(x.v)}`).join(" · ")}</small>}
          </div>))}</div>
        </Card>
        <section className="card" style={{padding:0,overflow:"hidden"}}>
          <div className="card-h" style={{padding:"22px 22px 0",marginBottom:12}}><h2>Últimos lançamentos</h2><button className="link" onClick={()=>setTab("extrato")}>Ver extrato</button></div>
          {ult.length?ult.map(e=>(<div className="tx" key={e.id} style={{gridTemplateColumns:"minmax(0,1fr) auto"}}>
            <div style={{minWidth:0}}><b style={{fontWeight:600,overflowWrap:"anywhere"}}>{e.descricao||"Sem descrição"}</b><div className="muted" style={{fontSize:13}}>{fmtDate(e.data).slice(0,5)} · {nomeCat(categorias,e)||"Sem categoria"}</div></div>
            <Valor v={e.valor}/>
          </div>)):<div className="empty">Nada lançado neste ciclo.</div>}
        </section>
      </div>
    </div>
  </>);
}

// ── TAB ANUAL — usa apenas extrato, sem fatura, sem transferências ──────────
const SeletorAno=({ano,setAno,anos})=>(<div className="seg">{anos.map(a=>(<button key={a} onClick={()=>setAno(a)} aria-pressed={a===ano}>{a}</button>))}</div>);
const tetoEixo=v=>{const p=10**Math.floor(Math.log10(v));return[1,2,4,6,8,10].map(k=>k*p).find(x=>x>=v);};
const eixo=v=>v>=1000?`${(v/1000).toLocaleString("pt-BR",{maximumFractionDigits:1})} mil`:v.toLocaleString("pt-BR");

function TabAnual({extrato,fatura,invId,categorias,saldoTotal,calcSaldoBanco,bancos,ano,setAno,anos,abrirMes}){
  const[foco,setFoco]=useState(null);
  const[aberta,setAberta]=useState(true);
  const meses=MONTHS.map((nome,mi)=>{
    const ext=semTransf(extrato.filter(e=>dateInCiclo(e.data,mi,ano)));
    const receitas=ext.filter(e=>categorias.find(c=>c.id===e.categoriaId)?.tipo==="receita").reduce((s,e)=>s+Math.abs(e.valor),0);
    const investido=ext.filter(e=>e.categoriaId===invId).reduce((s,e)=>s-e.valor,0);
    const despesas=ext.filter(e=>{if(e.categoriaId===invId)return false;const c=categorias.find(c=>c.id===e.categoriaId);return!c||c.tipo==="despesa";}).reduce((s,e)=>s+Math.abs(e.valor),0);
    return{nome,mi,receitas,despesas,investido,saldo:receitas-despesas-investido};
  });
  const totalR=meses.reduce((s,m)=>s+m.receitas,0),totalD=meses.reduce((s,m)=>s+m.despesas,0),totalI=meses.reduce((s,m)=>s+m.investido,0),res=totalR-totalD-totalI;
  const abs12=MONTHS.map((_,mi)=>abrirFatura(extrato,fatura,categorias,mi,ano,invId)).filter(Boolean),temAb=abs12.length>0;
  const doAno=semTransf(extrato).filter(e=>cicloDaData(e.data)?.ano===ano);
  const cats=comOutras((aberta?abs12:[]).reduce(comFatura,categorias.filter(c=>c.tipo==="despesa"&&c.id!==invId).map(c=>({id:c.id,nome:c.nome,real:doAno.filter(e=>e.categoriaId===c.id).reduce((s,e)=>s+Math.abs(e.valor),0)}))).filter(c=>c.real>.005).sort((a,b)=>b.real-a.real),10);
  const vazio=!totalR&&!totalD&&!totalI;
  const teto=tetoEixo(Math.max(...meses.map(m=>Math.max(m.receitas,m.despesas,m.investido)),1));
  const alt=v=>v>0?`max(3px,${v/teto*100}%)`:0;
  const f=foco===null?null:meses[foco];
  return(<>
    <div className="head"><h1>Ano de {ano}</h1><SeletorAno ano={ano} setAno={setAno} anos={anos}/></div>
    <Card><div className="stats">
      <Stat label="Ganhou" value={fmt(totalR)}/><Stat label="Gastou" value={fmt(totalD)} sub={vazio?null:"sem contar investimentos"}/>
      <Stat label="Investiu" value={fmt(totalI)}/>
      <Stat label={res>=0?"Sobrou":"Faltou"} value={fmt(Math.abs(res))} cls={res<0?"neg":vazio?"":"pos"} sub={vazio?null:"depois de gastar e investir"}/>
    </div></Card>
    <Card>
      <div className="card-h"><h2>Mês a mês</h2><div className="key"><span><i style={{background:"var(--rec)"}}/>Ganhou</span><span><i style={{background:"var(--desp)"}}/>Gastou</span><span><i style={{background:"var(--inv)"}}/>Investiu</span></div></div>
      {vazio?<div className="empty">Nenhum lançamento em {ano}.</div>:<>
        <div className="plot" onMouseLeave={()=>setFoco(null)}>
          {[1,.75,.5,.25,0].map(k=><div key={k} className="grid" style={{bottom:`${k*100}%`,borderTopColor:k?undefined:"transparent"}}><span className="num">{eixo(teto*k)}</span></div>)}
          <div className="cols">{meses.map(m=>(<button key={m.mi} className={foco===m.mi?"on":""} aria-label={`${m.nome}: ganhou ${fmt(m.receitas)}, gastou ${fmt(m.despesas)}, investiu ${fmt(m.investido)}`} onMouseEnter={()=>setFoco(m.mi)} onFocus={()=>setFoco(m.mi)} onBlur={()=>setFoco(null)} onClick={()=>setFoco(m.mi)}><i style={{height:alt(m.receitas),background:"var(--rec)"}}/><i style={{height:alt(m.despesas),background:"var(--desp)"}}/><i style={{height:alt(m.investido),background:"var(--inv)"}}/></button>))}</div>
          {f&&<div className="tip num" style={{left:`clamp(70px,${(foco+.5)/12*100}%,calc(100% - 90px))`}}><b>{f.nome}</b><div><span>Ganhou</span><span>{fmt(f.receitas)}</span></div><div><span>Gastou</span><span>{fmt(f.despesas)}</span></div><div><span>Investiu</span><span>{fmt(f.investido)}</span></div><div><span>{f.saldo>=0?"Sobrou":"Faltou"}</span><span>{fmt(Math.abs(f.saldo))}</span></div></div>}
        </div>
        <div className="xax" aria-hidden="true">{MONTHS.map(m=><span key={m}>{m.slice(0,3)}</span>)}</div>
      </>}
    </Card>
    <div className="two">
      <Card><div className="card-h"><h2>Resumo por mês</h2></div>
        <table className="ano"><thead><tr><th>Mês</th><th>Ganhou</th><th>Gastou</th><th>Investiu</th><th>Sobrou</th></tr></thead>
        <tbody>{meses.map(m=>(<tr key={m.mi} className="tr-go"><td><button className="link" onClick={()=>abrirMes(m.mi)}>{m.nome}</button></td><td className="num">{fmtNum(m.receitas)}</td><td className="num">{fmtNum(m.despesas)}</td><td className="num">{fmtNum(m.investido)}</td><td className={"num "+(m.saldo<0?"neg":m.saldo>0?"pos":"muted")} style={{fontWeight:600}}>{fmtNum(m.saldo)}</td></tr>))}</tbody></table>
      </Card>
      <div className="col">
        {cats.length>0&&<Card><div className="card-h"><h2>Gastos do ano por categoria</h2>{temAb&&<VerFatura aberta={aberta} set={setAberta}/>}</div><BarrasCat itens={cats}/></Card>}
        {bancos.length>0&&<Card><div className="card-h"><h2>Contas</h2><p className="num">Total{bancos.some(ehReserva)?" sem reservas":""} {fmt(saldoTotal)}</p></div><div className="bars">{bancos.map(b=>{const sal=calcSaldoBanco[b.id]||0;return(<div key={b.id} style={{display:"flex",justifyContent:"space-between",gap:12}}><div><b style={{fontWeight:600}}>{b.nome}</b><div className="muted" style={{fontSize:13}}>Saldo inicial {fmt(b.saldoInicial||0)}</div></div><strong className={"num "+(sal<0?"neg":"")}>{fmt(sal)}</strong></div>);})}</div></Card>}
      </div>
    </div>
  </>);
}

// ── TAB MENSAL — usa apenas extrato, com subcategorias expansíveis ──────────
const OrcInput=({orcKey,prev,upd})=>(<MoneyInput value={prev||0} zeroVazio placeholder="0,00" onCommit={v=>upd(orcKey,v)} inputStyle={{background:C.surface,border:`1px solid ${C.border}`,borderRadius:8,color:C.text,padding:"7px 9px",fontSize:14,width:"100%",fontWeight:500}}/>);
const MesesChips=({sel,setSel,desativados=[]})=>(<div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{MONTHS.map((m,i)=>{const off=desativados.includes(i),on=!off&&sel.includes(i);return(<button key={i} disabled={off} aria-pressed={on} onClick={()=>setSel(on?sel.filter(x=>x!==i):[...sel,i].sort((a,b)=>a-b))} style={{padding:"6px 11px",borderRadius:99,fontSize:12,fontWeight:700,cursor:off?"not-allowed":"pointer",opacity:off?.4:1,background:on?C.accent:C.surface,color:on?C.white:C.textMid,border:`1px solid ${on?C.accent:C.border}`}}>{m.slice(0,3)}</button>);})}</div>);

function Planejador({orc,aplicar,extrato,categorias,mesSel,ano,anos,irPara,onClose}){
  const atual=cicloAtual(),refAtual=refCiclo(atual.mi,atual.ano);
  // Em dezembro o natural é planejar o ano seguinte
  const destIni=atual.mi===11?atual.ano+1:atual.ano;
  const mesesComDados=a=>MONTHS.map((_,i)=>i).filter(i=>semTransf(extrato).some(e=>e.categoriaId&&dateInCiclo(e.data,i,a)));
  const basePadrao=a=>mesesComDados(a).filter(i=>refCiclo(i,a)<refAtual);
  const destPadrao=a=>MONTHS.map((_,i)=>i).filter(i=>refCiclo(i,a)>=refAtual);
  const[modo,setModo]=useState("copiar");
  const[srcMes,setSrcMes]=useState(mesSel);
  const[srcAno,setSrcAno]=useState(ano);
  const[baseAno,setBaseAno]=useState(anos.includes(destIni-1)?destIni-1:atual.ano);
  const[baseMeses,setBaseMeses]=useState(()=>basePadrao(anos.includes(destIni-1)?destIni-1:atual.ano));
  const[destAno,setDestAno]=useState(destIni);
  const[destMeses,setDestMeses]=useState(()=>destPadrao(destIni));
  const[substituir,setSubstituir]=useState(false);
  const[feito,setFeito]=useState(null);
  const copiar=modo==="copiar";
  const semDados=MONTHS.map((_,i)=>i).filter(i=>!mesesComDados(baseAno).includes(i));
  const bloqueados=copiar&&srcAno===destAno?[srcMes]:[];
  const destinos=destMeses.filter(i=>!bloqueados.includes(i));
  const valores=copiar?valoresDoPrevisto(orc,categorias,srcMes,srcAno):valoresDaMedia(extrato,categorias,baseMeses,baseAno);
  const soma=t=>valores.filter(v=>v.c.tipo===t).reduce((s,v)=>s+v.valor,0);
  const vazio=valores.every(v=>!v.valor);
  const{mudancas,mantidos,trocados}=montarPlano(valores,orc,destinos,destAno,substituir);
  const qtd=Object.keys(mudancas).length;
  const opAnos=anos.map(a=>({value:a,label:String(a)}));
  const lbl={fontSize:12.5,color:C.textMid,fontWeight:600,marginBottom:6};
  const executar=()=>{
    const antes={};Object.keys(mudancas).forEach(k=>{antes[k]=orc[k]||0;});
    aplicar(()=>mudancas);
    setFeito({antes,depois:mudancas,texto:`Previsto preenchido em ${destinos.map(i=>MONTHS[i].slice(0,3)).join(", ")}/${destAno}.`});
    irPara(destinos[0],destAno);
  };
  const desfazer=()=>{
    // só volta o que não foi editado à mão depois
    aplicar(p=>Object.fromEntries(Object.entries(feito.antes).filter(([k])=>(p[k]||0)===feito.depois[k])));
    setFeito(null);
  };
  return(<Card>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:10,marginBottom:14}}>
      <div style={{fontSize:14,fontWeight:700}}>Planejar orçamento</div>
      <Btn onClick={onClose} variant="ghost" style={{fontSize:12}}>Fechar</Btn>
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap",marginBottom:16}}>{[["copiar","Copiar o previsto de um mês"],["media","Usar a média real"]].map(([k,l])=>(<Btn key={k} onClick={()=>{setModo(k);setFeito(null);}} variant={modo===k?"primary":"ghost"}>{l}</Btn>))}</div>
    {copiar
      ?<div style={{marginBottom:16}}><div style={lbl}>Copiar de</div><div style={{display:"flex",gap:8,flexWrap:"wrap"}}><Sel value={srcMes} onChange={v=>setSrcMes(Number(v))} options={MONTHS.map((m,i)=>({value:i,label:m}))} style={{minWidth:140}}/><Sel value={srcAno} onChange={v=>setSrcAno(Number(v))} options={opAnos} style={{minWidth:90}}/></div></div>
      :<div style={{marginBottom:16}}><div style={lbl}>Média dos meses de</div><div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}><Sel value={baseAno} onChange={v=>{setBaseAno(Number(v));setBaseMeses(basePadrao(Number(v)));}} options={opAnos} style={{minWidth:90}}/><MesesChips sel={baseMeses} setSel={setBaseMeses} desativados={semDados}/></div><div style={{fontSize:12.5,color:C.textMid,marginTop:8}}>O ciclo em andamento fica desmarcado, porque ainda está incompleto. Entram só lançamentos do extrato que têm categoria.</div></div>}
    <div style={{marginBottom:16}}><div style={lbl}>Preencher em</div><div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}><Sel value={destAno} onChange={v=>{setDestAno(Number(v));setDestMeses(destPadrao(Number(v)));}} options={opAnos} style={{minWidth:90}}/><MesesChips sel={destMeses} setSel={setDestMeses} desativados={bloqueados}/></div></div>
    <label style={{display:"flex",gap:8,alignItems:"center",fontSize:12.5,fontWeight:600,color:C.textMid,marginBottom:14,cursor:"pointer"}}><input type="checkbox" checked={substituir} onChange={e=>setSubstituir(e.target.checked)}/>Substituir valores que já estão preenchidos</label>
    <div style={{fontSize:12.5,color:C.textMid,fontWeight:600,marginBottom:14,lineHeight:1.6}}>
      {vazio?(copiar?`${MONTHS[srcMes]}/${srcAno} não tem previsto preenchido.`:"Escolha pelo menos um mês com lançamentos categorizados."):<>
        <div>Por mês: receitas <b style={{color:C.green}}>{fmt(soma("receita"))}</b> · despesas <b style={{color:C.red}}>{fmt(soma("despesa"))}</b></div>
        {mantidos>0&&<div>{mantidos} valor{mantidos>1?"es":""} já preenchido{mantidos>1?"s":""} não {mantidos>1?"serão alterados":"será alterado"}.</div>}
        {trocados>0&&<div style={{color:C.red}}>{trocados} valor{trocados>1?"es":""} já preenchido{trocados>1?"s":""} {trocados>1?"serão substituídos":"será substituído"}.</div>}
      </>}
    </div>
    <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
      <Btn onClick={executar} disabled={vazio||!qtd}>{destinos.length?`Preencher ${destinos.length} ${destinos.length>1?"meses":"mês"}`:"Escolha os meses"}</Btn>
      {feito&&<><span role="status" style={{fontSize:12.5,fontWeight:700,color:C.green}}>{feito.texto}</span><Btn onClick={desfazer} variant="ghost" style={{fontSize:12}}>Desfazer</Btn></>}
    </div>
  </Card>);
}

function TabMensal({extrato,orcamentos,categorias,mesSel,setMesSel,ano,setAno,anos,planejar,setPlanejar,fatura,invId}){
  const orc=orcamentos.data,upd=orcamentos.update;
  const{start,end}=getCiclo(mesSel,ano);
  const r=resumoMes(extrato,categorias,orc,mesSel,ano,invId),abF=abrirFatura(extrato,fatura,categorias,mesSel,ano,invId);
  const[expanded,setExpanded]=useState({});
  const comSubs=categorias.filter(c=>(c.subcategorias||[]).length>0);
  const todasAbertas=comSubs.length>0&&comSubs.every(c=>expanded[c.id]);
  const somaSub=(cid,f)=>r.lanc.filter(e=>e.categoriaId===cid&&f(e.subcategoriaId)).reduce((s,e)=>s+(cid===invId?-e.valor:Math.abs(e.valor)),0);
  const difR=r.recReal-r.despReal-r.invReal,difP=r.recPrev-r.despPrev-r.invPrev;
  const ir=(m,a)=>{setMesSel(m);setAno(a);};
  const linha=({key,nome,cor,sub,chave,prev,real,tipo,abre,aberto,soReal})=>{
    const dif=tipo==="despesa"?prev-real:real-prev,rot=tipo==="despesa"?"Resta":"Diferença";
    const Nome=abre?"button":"div";
    return(<div className={"orow"+(sub?" sub":"")} key={key}>
      <Nome className="o-n" {...(abre?{onClick:abre,"aria-expanded":!!aberto}:{})}>{cor&&<i style={{background:cor}}/>}<span>{nome}</span>{abre&&<Icone n="baixo" t={16} className={"chev"+(aberto?" open":"")}/>}</Nome>
      <div className="r"><span className="lb">Previsto</span>{chave?<OrcInput orcKey={chave} prev={prev} upd={upd}/>:soReal?<span className="muted">–</span>:<span className="num" title="Soma das subcategorias">{fmtNum(prev)}</span>}</div>
      <div className="r"><span className="lb">Real</span><span className="num" style={{fontWeight:600}}>{fmtNum(real)}</span></div>
      <div className="r"><span className="lb">{rot}</span>{prev?<span className={"num "+(dif<0?"neg":dif>0?"pos":"muted")} style={{fontWeight:600}}>{fmtNum(dif)}</span>:<span className="muted" title="Sem previsto">–</span>}</div>
      <div className="o-bar">{!soReal&&<ProgressBar value={real} max={prev} color={tipo==="despesa"?"var(--desp)":tipo==="invest"?"var(--inv)":"var(--rec)"} semTeto={tipo!=="despesa"}/>}</div>
    </div>);
  };
  const grupo=(tipo,titulo)=>{
    const cats=r.cats.filter(c=>c.tipo===tipo),d=tipo==="despesa";
    return(<Card>
      <div className="card-h"><h2>{titulo}</h2><p className="num">{fmt(d?r.despReal:tipo==="invest"?r.invReal:r.recReal)} de {fmt(d?r.despPrev:tipo==="invest"?r.invPrev:r.recPrev)}</p></div>
      {cats.length===0?<div className="empty">Nenhuma categoria. Crie uma em Cadastro.</div>:<>
        <div className="orow ohead"><span>Categoria</span><span className="r">Previsto</span><span className="r">Real</span><span className="r">{d?"Resta":"Diferença"}</span><span>{d?"Usado":tipo==="invest"?"Investido":"Recebido"}</span></div>
        {cats.map(c=>{
          const o=categorias.find(x=>x.id===c.id),subs=o.subcategorias||[],ab=expanded[c.id],kc=keyOrc(mesSel,ano,c.id);
          return(<React.Fragment key={c.id}>
            {linha({key:c.id,nome:c.nome,cor:o.cor,prev:c.prev,real:c.real,tipo,chave:subs.length?null:kc,abre:subs.length||abF?.ccId===c.id?()=>setExpanded(p=>({...p,[c.id]:!p[c.id]})):null,aberto:ab})}
            {ab&&abF?.ccId===c.id&&[...Object.entries(abF.dist).map(([id,v])=>[id,categorias.find(x=>x.id===id)?.nome,v]).sort((x,y)=>y[2]-x[2]),...(abF.sem?[["sem","Sem compra detalhada",abF.sem]]:[])].map(([id,nome,v])=>linha({key:"f_"+id,nome,sub:true,real:v,prev:0,tipo,soReal:true}))}
            {ab&&subs.map(s=>{const k=keyOrc(mesSel,ano,c.id,s.id);return linha({key:s.id,nome:s.nome,sub:true,chave:k,prev:orc[k]||0,real:somaSub(c.id,x=>x===s.id),tipo});})}
            {ab&&subs.length>0&&linha({key:c.id+"_sem",nome:"Sem subcategoria",sub:true,chave:kc,prev:orc[kc]||0,real:somaSub(c.id,x=>!subs.some(s=>s.id===x)),tipo})}
          </React.Fragment>);
        })}
      </>}
    </Card>);
  };
  return(<>
    <div className="head"><PassoMes mes={mesSel} ano={ano} ir={ir}/>
      <div className="acts"><SeletorAno ano={ano} setAno={setAno} anos={anos}/><Btn onClick={()=>setPlanejar(!planejar)} variant={planejar?"ghost":"primary"}>Planejar orçamento</Btn></div>
    </div>
    {planejar&&<Planejador orc={orc} aplicar={orcamentos.aplicar} extrato={extrato} categorias={categorias} mesSel={mesSel} ano={ano} anos={anos} irPara={ir} onClose={()=>setPlanejar(false)}/>}
    <Card><div className="stats">
      <Stat label="Receitas" value={fmt(r.recReal)} sub={`Previsto ${fmt(r.recPrev)}`}/>
      <Stat label="Gastos" value={fmt(r.despReal)} sub={`Previsto ${fmt(r.despPrev)}`}/>
      <Stat label="Investido" value={fmt(r.invReal)} sub={`Previsto ${fmt(r.invPrev)}`}/>
      <Stat label={difR>=0?"Sobrou":"Faltou"} value={fmt(Math.abs(difR))} cls={difR<0?"neg":difR>0?"pos":""} sub={`Previsto ${fmt(difP)}`}/>
    </div></Card>
    <div className="head"><p>Ciclo de {start.toLocaleDateString("pt-BR")} a {end.toLocaleDateString("pt-BR")}</p>{comSubs.length>0&&<button className="link" onClick={()=>setExpanded(todasAbertas?{}:Object.fromEntries(comSubs.map(c=>[c.id,true])))}>{todasAbertas?"Recolher subcategorias":"Mostrar subcategorias"}</button>}</div>
    {grupo("despesa","Gastos")}
    {invId&&grupo("invest","Investimentos")}
    {grupo("receita","Receitas")}
  </>);
}

function CsvImportBox({dica,placeholder,onImport,onClose,extra,oculto}){
  const[csv,setCsv]=useState("");
  const linhas=csv.trim().split("\n").filter(Boolean).length;
  return(<div style={{display:oculto?"none":"contents"}}>
    {extra}
    <label style={{display:"flex",flexDirection:"column",gap:5}}><span style={LBL}>Arquivo do banco (.csv)</span><input type="file" accept=".csv,.txt,text/csv" onChange={async e=>{const f=e.target.files[0];if(f)setCsv(await lerCsv(f));}}/></label>
    <label style={{display:"flex",flexDirection:"column",gap:5}}><span style={LBL}>Ou cole o conteúdo aqui</span><textarea rows={8} value={csv} onChange={e=>setCsv(e.target.value)} placeholder={placeholder}/><span className="muted" style={{fontSize:13}}>{dica}</span></label>
    <div className="dlg-f"><span/><div style={{display:"flex",gap:8}}><Btn onClick={onClose} variant="ghost">Cancelar</Btn><Btn onClick={()=>onImport(csv)} disabled={!csv.trim()}>Conferir{linhas>0?` ${linhas} linha${linhas>1?"s":""}`:""}</Btn></div></div>
  </div>);
}

// ── Ajuda na importação: categoria sugerida pelo histórico e aviso de repetidos ──
const chaveDesc=s=>semAcento(s).replace(/[^a-z ]/g," ").replace(/\s+/g," ").trim();
// Vence a categoria mais usada nos 12 casos mais recentes, se for maioria clara
const maisUsada=(l,min)=>{
  const u=l.slice(-12),n={};u.forEach(h=>{const k=h.categoriaId+"|"+(h.subcategoriaId||"");n[k]=(n[k]||0)+1;});
  const[k,q]=Object.entries(n).sort((a,b)=>b[1]-a[1])[0]||[];
  if(!k||q/u.length<min)return null;
  const[categoriaId,subcategoriaId]=k.split("|");
  if(categoriaId!==CAT_TRANSF)return{categoriaId,subcategoriaId};
  // transferência só é sugerida se der para saber a conta de destino
  const para=u.filter(h=>h.categoriaId===CAT_TRANSF).pop().transferenciaParaId;return para?{categoriaId,subcategoriaId:"",transferenciaParaId:para}:null;
};
// principal = histórico da mesma tela; outro = da outra tela (extrato × cartão), usado só se a principal não conhece a descrição
const criarSugestor=(principal,outro,categorias,ocultaTransf)=>{
  const indice=lista=>{const m={};lista.filter(e=>e.categoriaId&&(categorias.some(c=>c.id===e.categoriaId)||e.categoriaId===CAT_TRANSF&&!ocultaTransf)).sort((a,b)=>(a.data||"")<(b.data||"")?-1:1).forEach(e=>new Set([chaveDesc(e.descricao),chaveDesc(e.descBanco)]).forEach(k=>{if(k)(m[k]=m[k]||[]).push(e);}));return m;};
  const A=indice(principal),B=indice(outro.filter(e=>e.categoriaId!==CAT_TRANSF));
  return e=>{
    const k=chaveDesc(e.descricao);if(!k)return null;
    const l=(A[k]||[]).filter(h=>h.valor>0===e.valor>0);
    if(l.length){
      const v=l.filter(h=>Math.abs(h.valor-e.valor)<.005),porValor=maisUsada(v,.75);
      if(porValor)return porValor;
      // descrição genérica do banco (PIX ENVIADO, COMPRA CARTAO...) aparece em várias categorias: só o valor serve de pista
      if(v.length||new Set(l.map(h=>h.categoriaId)).size>2)return null;
      return maisUsada(l,.75);
    }
    return e.valor<0?maisUsada((B[k]||[]).filter(h=>h.valor<0),.75):null;
  };
};
// Repetido = mesma data, valor e conta/cartão já lançados. Conta quantos existem:
// dois consórcios iguais no mesmo dia só são repetidos se já houver dois.
const marcarRepetidos=(novos,existentes,campo)=>{
  const k=e=>[e.data,Math.abs(e.valor).toFixed(2),e.valor>0?"+":"-",e[campo]||""].join("|"),livres={};
  existentes.forEach(e=>{(livres[k(e)]=livres[k(e)]||[]).push(e);});
  const tirar=(n,mesmaDesc)=>{const l=livres[k(n)]||[],i=mesmaDesc?l.findIndex(e=>[chaveDesc(e.descricao),chaveDesc(e.descBanco)].includes(chaveDesc(n.descricao))):l.length-1;return i<0?null:l.splice(i,1)[0];};
  const r=novos.map(n=>tirar(n,true));
  return r.map((x,i)=>x||tirar(novos[i],false));
};

// Número da parcela escrito na descrição: "3/6" ou "3 de 6"
const numParcela=s=>{const m=[...String(s||"").matchAll(/(?:^|[^\d\/])(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})(?![\d\/])/gi)].pop();const a=m&&+m[1],b=m&&+m[2];return m&&a>0&&b>1&&a<=b?{k:a,n:b}:null;};
const difValor=(a,b)=>Math.abs(Math.abs(a.valor)-Math.abs(b.valor));
// Liga cada linha do banco à parcela prevista correspondente. O banco pode mudar alguns centavos: até R$ 0,10
// vale se o número da parcela confere ou se a compra é antiga demais para ser desta fatura.
const casarPrevistas=(novos,previstas)=>{
  const pares=[];
  novos.forEach((n,i)=>n&&previstas.forEach((p,j)=>{
    const dif=difValor(n,p),num=numParcela(n.descricao),conf=!!num&&num.k===p.parcela&&num.n===p.totalParcelas;
    const corte=new Date(p.ano_fatura,p.mes_fatura,15-42,12).toISOString().slice(0,10);
    if(dif<.02||dif<.105&&(conf||!num&&n.data<corte))pares.push([dif-(conf?1:0),i,j]);
  }));
  const r=novos.map(()=>null),usadas=new Set();
  pares.sort((a,b)=>a[0]-b[0]).forEach(([,i,j])=>{if(!r[i]&&!usadas.has(j)){r[i]=previstas[j];usadas.add(j);}});
  return r;
};
// Mesmo valor com a data poucos dias diferente: compra digitada à mão ou que o banco ainda não tinha confirmado
const acharParecidos=(novos,existentes)=>{
  const livres=existentes.slice(),dias=(a,b)=>Math.abs(new Date(a)-new Date(b))/864e5;
  return novos.map(n=>{
    if(!n)return null;
    const i=livres.findIndex(x=>difValor(n,x)<.005&&x.data&&dias(n.data,x.data)<=4&&(!x.descBanco||[chaveDesc(x.descBanco),chaveDesc(x.descricao)].includes(chaveDesc(n.descricao))));
    return i<0?null:livres.splice(i,1)[0];
  });
};
// Conferência antes de importar: nada é gravado até confirmar.
// itens = [{e, sug, rep}] — sug: categoria sugerida; rep: lançamento já existente igual a este.
function ConferirImport({itens,ignoradas,categorias,bancos,cartao,onConfirm,onVoltar}){
  const[l,setL]=useState(()=>itens.map(x=>({...x,usar:!x.rep,daSug:!!x.sug,e:{...x.e,...(x.sug||{})}})));
  const[lim,setLim]=useState(100);
  const mexe=(i,f)=>setL(p=>p.map((x,j)=>j===i?f(x):x));
  const cat=(i,m)=>mexe(i,x=>({...x,daSug:false,e:{...x.e,...m}}));
  const usar=l.filter(x=>x.usar),reps=l.filter(x=>x.rep).length,sug=usar.filter(x=>x.daSug).length,pv=usar.filter(x=>x.prev).length,sem=usar.filter(x=>!x.e.categoriaId).length;
  const pl=(n,s,p)=>`${n} ${n===1?s:p}`;
  return(<>
    <div className="note" style={{display:"block"}}>
      <b>{pl(l.length,"lançamento encontrado","lançamentos encontrados")}.</b> {sug>0&&`${pl(sug,"já veio","já vieram")} com categoria sugerida. `}{sem>0&&`${pl(sem,"está","estão")} sem categoria: escolha agora ou depois, na lista. `}{reps>0&&`${pl(reps,"parece repetido e está desmarcado","parecem repetidos e estão desmarcados")}. `}{pv>0&&`${pl(pv,"entra no lugar da parcela que já estava prevista","entram no lugar de parcelas que já estavam previstas")}. `}{ignoradas>0&&`${pl(ignoradas,"linha ignorada","linhas ignoradas")} por não ter data (cabeçalho, por exemplo).`}
    </div>
    <div className="conf">{l.slice(0,lim).map((x,i)=>(<div key={i} className={"conf-l"+(x.usar?"":" off")}>
      <input type="checkbox" checked={x.usar} aria-label={`Importar ${x.e.descricao||"lançamento"} de ${fmtDate(x.e.data)}`} onChange={ev=>mexe(i,y=>({...y,usar:ev.target.checked}))}/>
      <div className="conf-d"><b>{x.e.descricao||"Sem descrição"}</b><small className="muted">{fmtDate(x.e.data)}{x.rep?` · já lançado${chaveDesc(x.rep.descricao)!==chaveDesc(x.e.descricao)?` como "${x.rep.descricao}"`:""}${x.rep.data!==x.e.data?` em ${fmtDate(x.rep.data)}`:""}`:x.prev?` · parcela já prevista: ${x.prev.descricao}`:""}</small></div>
      {cartao?<span className="val num">{fmt(Math.abs(x.e.valor))}</span>:<Valor v={x.e.valor}/>}
      {x.usar&&<div className="conf-c">
        <CatSelect catId={x.e.categoriaId||""} subId={x.e.subcategoriaId||""} onCat={v=>cat(i,{categoriaId:v,subcategoriaId:"",transferenciaParaId:""})} onSub={v=>cat(i,{subcategoriaId:v})} categorias={categorias} tipoFiltro={cartao?"despesa":undefined} ocultaTransf={cartao}/>
        {x.e.categoriaId===CAT_TRANSF&&<select aria-label="Entra na conta" className="field" value={x.e.transferenciaParaId||""} onChange={ev=>cat(i,{transferenciaParaId:ev.target.value})}><option value="">Entra na conta…</option>{bancos.filter(b=>b.id!==x.e.bancoId).map(b=><option key={b.id} value={b.id}>{b.nome}</option>)}</select>}
        {x.daSug&&<span className="tag">sugerida</span>}
      </div>}
    </div>))}{l.length>lim&&<Btn variant="ghost" onClick={()=>setLim(lim+200)}>Mostrar mais ({l.length-lim})</Btn>}</div>
    <div className="dlg-f"><Btn variant="ghost" onClick={onVoltar}>Voltar</Btn><Btn disabled={!usar.length} onClick={()=>onConfirm(usar.map(x=>x.e),l.length-usar.length)}>Importar {usar.length}</Btn></div>
  </>);
}
// Lê o arquivo do banco: UTF-8 ou, se não for, o padrão antigo do Windows
const lerCsv=async f=>{const b=await f.arrayBuffer();try{return new TextDecoder("utf-8",{fatal:true}).decode(b).replace(/^\uFEFF/,"");}catch(e){return new TextDecoder("windows-1252").decode(b);}};

const hojeLocal=()=>new Date(Date.now()-new Date().getTimezoneOffset()*6e4).toISOString().slice(0,10);

// Edição de um lançamento (extrato ou cartão). Só grava ao salvar.
function EditorLanc({item,novo,cartao,categorias,bancos=[],cartoes=[],anos=[],onSave,onDelete,onClose,children}){
  const[d,setD]=useState(item);
  const[saida,setSaida]=useState(item.valor<=0);
  const set=(k,v)=>setD(p=>({...p,[k]:v}));
  const transf=!cartao&&d.categoriaId===CAT_TRANSF;
  const salvar=ev=>{
    ev.preventDefault();
    const abs=Math.abs(d.valor||0),neg=cartao?item.valor<=0:transf||saida;
    onSave({...d,descricao:(d.descricao||"").trim(),valor:neg?-abs:abs,...(cartao?{}:{transferenciaParaId:transf?d.transferenciaParaId||"":""})});
  };
  return(<Janela titulo={novo?(cartao?"Nova compra":"Novo lançamento"):(cartao?"Editar compra":"Editar lançamento")} onClose={onClose}>
    {children}
    <form onSubmit={salvar} style={{display:"contents"}}>
      <div className="fgrid">
        {!cartao&&!transf&&<div className="w"><div className="seg" style={{width:"fit-content"}}>{[[true,"Saída"],[false,"Entrada"]].map(([v,l])=><button type="button" key={l} aria-pressed={saida===v} onClick={()=>setSaida(v)}>{l}</button>)}</div></div>}
        <Inp label="Descrição" value={d.descricao||""} onChange={v=>set("descricao",v)} style={{gridColumn:"1/-1"}}/>
        <label style={{display:"flex",flexDirection:"column",gap:5}}><span style={LBL}>Valor (R$)</span><MoneyInput value={Math.abs(d.valor||0)} zeroVazio onCommit={v=>set("valor",Math.abs(v))} inputStyle={CAMPO}/></label>
        <Inp label="Data" type="date" value={d.data||""} onChange={v=>set("data",v)}/>
        <div className="w" style={{display:"flex",flexDirection:"column",gap:5}}><span style={LBL}>Categoria</span><CatSelect catId={d.categoriaId||""} subId={d.subcategoriaId||""} onCat={v=>setD(p=>({...p,categoriaId:v,subcategoriaId:""}))} onSub={v=>set("subcategoriaId",v)} categorias={categorias} tipoFiltro={cartao?"despesa":undefined} ocultaTransf={cartao}/></div>
        {cartao?<>
          <Sel label="Cartão" value={d.cartaoId||""} onChange={v=>set("cartaoId",v)} options={cartoes.map(c=>({value:c.id,label:c.nome}))} placeholder="Selecione" style={{gridColumn:"1/-1"}}/>
          <Sel label="Mês da fatura" value={d.mes_fatura} onChange={v=>set("mes_fatura",Number(v))} options={MONTHS.map((m,i)=>({value:i,label:m}))}/>
          <Sel label="Ano da fatura" value={d.ano_fatura} onChange={v=>set("ano_fatura",Number(v))} options={anos.map(a=>({value:a,label:String(a)}))}/>
        </>:<>
          <Sel label={transf?"Sai da conta":"Conta"} value={d.bancoId||""} onChange={v=>set("bancoId",v)} options={bancos.map(b=>({value:b.id,label:b.nome}))} placeholder="Selecione" style={transf?{}:{gridColumn:"1/-1"}}/>
          {transf&&<Sel label="Entra na conta" value={d.transferenciaParaId||""} onChange={v=>set("transferenciaParaId",v)} options={bancos.filter(b=>b.id!==d.bancoId).map(b=>({value:b.id,label:b.nome}))} placeholder="Selecione"/>}
        </>}
      </div>
      <div className="dlg-f">{novo?<span/>:<BotaoExcluir onClick={onDelete}/>}<div style={{display:"flex",gap:8}}><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" disabled={!d.valor||!d.data}>Salvar</Btn></div></div>
    </form>
  </Janela>);
}

// Lista de lançamentos em linhas. Os sem categoria podem ser categorizados direto na lista.
function ListaLanc({itens,porDia,categorias,origem,onAbrir,onCat,cartao,vazio}){
  const[lim,setLim]=useState(60);
  const[mexidos,setMexidos]=useState(()=>new Set()); // recém-categorizados mantêm o seletor, para dar tempo de escolher a subcategoria
  if(!itens.length)return<div className="empty">{vazio}</div>;
  let dia=null;
  return(<div className={cartao?"duas":""}>{itens.slice(0,lim).map(e=>{
    const cab=porDia&&e.data!==dia;dia=e.data;
    const cat=categorias.find(c=>c.id===e.categoriaId),rapido=!e.categoriaId||mexidos.has(e.id);
    return(<React.Fragment key={e.id}>
      {cab&&<div className="day">{e.data?new Date(e.data+"T12:00:00").toLocaleDateString("pt-BR",{weekday:"long",day:"numeric",month:"long",year:"numeric"}):"Sem data"}</div>}
      <div className="tx">
        <button className="tx-open" onClick={()=>onAbrir(e)}>{e.descricao||"Sem descrição"}{e.grupoParcela&&!new RegExp(`\\(${e.parcela}/${e.totalParcelas}\\)`).test(e.descricao)&&<span className="tag">{e.parcela}/{e.totalParcelas}</span>}{e.prevista&&<span className="tag">prevista</span>}{e.origem==="app"&&<span className="tag">gasto rápido</span>}</button>
        <div className="cat">{rapido
          ?<span className="pick"><CatSelect catId={e.categoriaId||""} subId={e.subcategoriaId||""} onCat={v=>{setMexidos(p=>new Set(p).add(e.id));onCat(e.id,{categoriaId:v,subcategoriaId:""});}} onSub={v=>onCat(e.id,{subcategoriaId:v})} categorias={categorias} tipoFiltro={cartao?"despesa":undefined} ocultaTransf={cartao}/></span>
          :<><i className="dot" style={{background:cat?cat.cor:"#B9A9AF"}}/><span>{nomeCat(categorias,e)||"Categoria removida"}</span></>}</div>
        <span className="src">{!porDia&&e.data?fmtDate(e.data).slice(0,5)+" · ":""}{origem(e)}</span>
        {cartao?<span className="val num">{fmt(Math.abs(e.valor))}</span>:<Valor v={e.valor}/>}
      </div>
    </React.Fragment>);
  })}{itens.length>lim&&<div className="more"><Btn variant="ghost" style={{width:"100%"}} onClick={()=>setLim(lim+100)}>Mostrar mais ({itens.length-lim})</Btn></div>}</div>);
}

// ── TAB EXTRATO ─────────────────────────────────────────────────────────────
function TabExtrato({extrato,setExtrato,categorias,bancos,calcSaldoBanco,mesSel,ano,irPara,soSemCat,catIni,fatura}){
  const{start,end}=getCiclo(mesSel,ano);
  const[showImp,setShowImp]=useState(false);
  const[conf,setConf]=useState(null);
  const[showFil,setShowFil]=useState(false);
  const[busca,setBusca]=useState("");
  const[filterBanco,setFilterBanco]=useState("");
  const[verTodos,setVerTodos]=useState(!!soSemCat);
  const[filterCat,setFilterCat]=useState(soSemCat?"__sem__":catIni||"");
  const[ordem,setOrdem]=useState("data_desc");
  const[impBanco,setImpBanco]=useState("");
  const[msg,setMsg]=useState("");
  const[edit,setEdit]=useState(null);

  // abre o mês do lançamento mais recente da lista
  const irParaMesDe=l=>{const c=cicloDaData(l.map(e=>e.data||"").sort().pop());if(c)irPara(c.mi,c.ano);};
  const conferir=(csv)=>{
    const novos=parseCSVLines(csv).map(e=>({...e,bancoId:impBanco,transferenciaParaId:""}));
    if(!novos.length){setMsg("!Nenhuma linha reconhecida. Confira se cada linha tem data, descrição e valor.");return false;}
    if(!impBanco&&bancos.length){setMsg("!Selecione a conta antes de continuar.");return false;}
    const sug=criarSugestor(extrato,fatura,categorias),reps=marcarRepetidos(novos,extrato,"bancoId");
    setMsg("");
    setConf({itens:novos.map((e,i)=>({e:{...e,descBanco:e.descricao},sug:sug(e),rep:reps[i]})),ignoradas:csv.trim().split("\n").filter(l=>l.trim()).length-novos.length});
    return true;
  };
  const handleImport=(novos,fora)=>{
    setExtrato(p=>[...p,...novos]);
    setMsg(`${novos.length} lançamento${novos.length>1?"s importados":" importado"}.${fora?` ${fora} ficaram de fora.`:""}`);
    irParaMesDe(novos);
    setShowImp(false);setConf(null);
  };
  const novo=()=>setEdit({novo:true,item:{id:Date.now()+Math.random(),data:verTodos||dateInCiclo(hojeLocal(),mesSel,ano)?hojeLocal():`${ano}-${String(mesSel+1).padStart(2,"0")}-15`,descricao:"",valor:0,categoriaId:"",subcategoriaId:"",bancoId:filterBanco||(bancos.length===1?bancos[0].id:""),transferenciaParaId:""}});
  const salvar=d=>{setExtrato(p=>edit.novo?[...p,d]:p.map(e=>e.id===d.id?d:e));if(edit.novo&&!verTodos)irParaMesDe([d]);setEdit(null);};

  const filtered=useMemo(()=>{
    let f=extrato;
    const q=semAcento(busca.trim());
    if(q)f=f.filter(e=>semAcento(e.descricao).includes(q)||fmtNum(Math.abs(e.valor)).includes(q));
    if(filterBanco)f=f.filter(e=>e.bancoId===filterBanco);
    if(!verTodos)f=f.filter(e=>dateInCiclo(e.data,mesSel,ano));
    if(filterCat==="transf")f=f.filter(e=>e.categoriaId===CAT_TRANSF);
    else if(filterCat==="__sem__")f=f.filter(e=>!e.categoriaId);
    else if(filterCat)f=f.filter(e=>e.categoriaId===filterCat);
    if(ordem!=="orig"){
      f=f.slice().sort((a,b)=>{
        if(ordem==="data_asc"||ordem==="data_desc"){
          const da=a.data||"",db=b.data||"";
          if(da===db)return 0;
          if(!da)return 1;
          if(!db)return -1;
          return ordem==="data_asc"?(da<db?-1:1):(da>db?-1:1);
        }
        const va=Math.abs(a.valor||0),vb=Math.abs(b.valor||0);
        return ordem==="valor_desc"?vb-va:va-vb;
      });
    }
    return f;
  },[extrato,busca,filterBanco,verTodos,mesSel,ano,filterCat,ordem]);
  const nFil=[verTodos,filterCat].filter(Boolean).length;
  const st=semTransf(filtered),ent=st.reduce((s,e)=>s+Math.max(e.valor,0),0),sai=st.reduce((s,e)=>s-Math.min(e.valor,0),0);
  const nomeBanco=id=>bancos.find(b=>b.id===id)?.nome;

  return(<>
    <div className="head">{verTodos?<h1>Todos os meses</h1>:<PassoMes mes={mesSel} ano={ano} ir={irPara}/>}<div className="acts"><Btn onClick={()=>{setShowImp(true);setMsg("");}} variant="ghost">Importar CSV</Btn><Btn onClick={novo}>Novo lançamento</Btn></div></div>
    {msg&&!showImp&&<div role="status" className={"msg"+(msg[0]==="!"?" bad":"")}>{msg.replace(/^!/,"")}</div>}
    {bancos.length>0&&<div className="cards">{bancos.map(b=>{const sal=calcSaldoBanco[b.id]||0,on=filterBanco===b.id;return(<button key={b.id} className="pcard" aria-pressed={on} onClick={()=>setFilterBanco(on?"":b.id)}><span><i style={{background:BANK_COLORS[b.banco]||C.accent}}/>{b.nome}</span><strong className={"num "+(sal<0?"neg":"")}>{fmt(sal)}</strong><small>{on?"Mostrando só esta conta":"Saldo atual"}</small></button>);})}</div>}
    <div className="tools">
      <input className="search" type="search" aria-label="Buscar lançamento" placeholder="Buscar por descrição ou valor" value={busca} onChange={e=>setBusca(e.target.value)}/>
      <Btn variant={showFil||nFil?"soft":"ghost"} onClick={()=>setShowFil(!showFil)}>Filtros{nFil?` (${nFil})`:""}</Btn>
      {(nFil>0||filterBanco||busca)&&<Btn variant="ghost" onClick={()=>{setBusca("");setFilterBanco("");setVerTodos(false);setFilterCat("");}}>Limpar</Btn>}
    </div>
    {showFil&&<Card><div className="filters">
      <Sel label="Período" value={verTodos?"t":"m"} onChange={v=>setVerTodos(v==="t")} options={[{value:"m",label:"Um mês"},{value:"t",label:"Todos os meses"}]}/>
      <Sel label="Categoria" value={filterCat} onChange={setFilterCat} options={[{value:"__sem__",label:"Sem categoria"},{value:"transf",label:"Transferências"},...categorias.map(c=>({value:c.id,label:c.nome}))]} placeholder="Todas as categorias"/>
      <Sel label="Ordenar por" value={ordem} onChange={setOrdem} options={[{value:"data_desc",label:"Mais recentes"},{value:"data_asc",label:"Mais antigos"},{value:"valor_desc",label:"Maior valor"},{value:"valor_asc",label:"Menor valor"},{value:"orig",label:"Ordem de importação"}]}/>
    </div></Card>}
    <section className="card" style={{padding:0,overflow:"hidden"}}>
      <div className="card-h" style={{padding:"20px 22px 0",marginBottom:4}}><h2>{filtered.length} lançamento{filtered.length!==1?"s":""}</h2><p>{!verTodos&&`${start.toLocaleDateString("pt-BR")} a ${end.toLocaleDateString("pt-BR")} · `}Entradas {fmt(ent)} · Saídas {fmt(sai)}</p></div>
      <ListaLanc key={[busca,filterBanco,verTodos,mesSel,ano,ordem].join("|")} itens={filtered} porDia={ordem.startsWith("data")} categorias={categorias} onAbrir={e=>setEdit({item:e})} onCat={(id,m)=>setExtrato(p=>p.map(e=>e.id===id?{...e,...m}:e))}
        origem={e=>e.categoriaId===CAT_TRANSF&&e.transferenciaParaId?`${nomeBanco(e.bancoId)||"?"} → ${nomeBanco(e.transferenciaParaId)||"?"}`:nomeBanco(e.bancoId)||"Sem conta"}
        vazio={!extrato.length?"Importe um CSV do banco ou crie um lançamento.":verTodos?"Nenhum lançamento com esses filtros.":busca||filterCat||filterBanco
          ?<>Nada em {MONTHS[mesSel].toLowerCase()} com esses filtros.<br/><button className="link" onClick={()=>setVerTodos(true)}>Procurar em todos os meses</button></>
          :<>Nenhum lançamento em {MONTHS[mesSel].toLowerCase()}.<br/><button className="link" onClick={()=>irParaMesDe(extrato)}>Ir para o último mês com lançamentos</button></>}/>
    </section>
    {showImp&&<Janela titulo={conf?"Conferir antes de importar":"Importar extrato"} larga={!!conf} onClose={()=>{if(conf&&!window.confirm("Fechar sem importar?"))return;setShowImp(false);setConf(null);}}>
      {conf&&<ConferirImport itens={conf.itens} ignoradas={conf.ignoradas} categorias={categorias} bancos={bancos} onConfirm={handleImport} onVoltar={()=>setConf(null)}/>}
      <CsvImportBox oculto={!!conf} dica="Cole o CSV do banco. O separador ; ou , é detectado sozinho." placeholder={"01/06/2026;Supermercado;-350,00\n15/06/2026;Salário;5000,00"} onImport={conferir} onClose={()=>setShowImp(false)}
        extra={<Sel label="Conta" value={impBanco} onChange={setImpBanco} options={bancos.map(b=>({value:b.id,label:`${b.nome} (${b.banco})`}))} placeholder="Selecione a conta"/>}/>
      {msg[0]==="!"&&<div role="alert" className="msg bad">{msg.slice(1)}</div>}
    </Janela>}
    {edit&&<EditorLanc key={edit.item.id} item={edit.item} novo={edit.novo} categorias={categorias} bancos={bancos} onSave={salvar} onDelete={()=>{setExtrato(p=>p.filter(e=>e.id!==edit.item.id));setEdit(null);}} onClose={()=>setEdit(null)}/>}
  </>);
}

// ── TAB INVESTIMENTOS — tudo vem dos lançamentos do extrato na categoria Investimento ──
// Saída na categoria = aporte (soma). Entrada na categoria = resgate (diminui).
// config = {catId, saldos:{[subcategoria ou "geral"]:{valor,data}}}; só entram no saldo os lançamentos a partir da data.
const catInvest=(categorias,config)=>categorias.find(c=>c.id===config.catId)||categorias.find(c=>semAcento(c.nome).trim().startsWith("invest")&&c.tipo==="despesa");
const refData=ds=>{const c=cicloDaData(ds);return c?refCiclo(c.mi,c.ano):null;};
const calcInvest=(extrato,cat,config)=>{
  const subs=cat.subcategorias||[],saldos=config.saldos||{};
  const lanc=extrato.filter(e=>e.categoriaId===cat.id).map(e=>({e,chave:subs.some(s=>s.id===e.subcategoriaId)?e.subcategoriaId:"geral",ref:refData(e.data),v:-(e.valor||0)}));
  const itens=[...subs.map(s=>({id:s.id,nome:s.nome})),{id:"geral",nome:subs.length?"Sem subcategoria":cat.nome}]
    .filter(i=>i.id!=="geral"||!subs.length||lanc.some(l=>l.chave==="geral")||saldos.geral?.valor)
    .map(i=>{
      const ini=saldos[i.id]||{},meus=lanc.filter(l=>l.chave===i.id),refIni=ini.valor&&ini.data?refData(ini.data):null;
      // saldo no fim do ciclo "ref" (ou hoje, sem ref); null = antes do saldo inicial, valor desconhecido
      const saldo=ref=>ref!==undefined&&refIni!==null&&ref<refIni?null:(ini.valor||0)+meus.filter(l=>(!ini.valor||!ini.data||!l.e.data||l.e.data>=ini.data)&&(ref===undefined||l.ref!==null&&l.ref<=ref)).reduce((s,l)=>s+l.v,0);
      return{...i,inicial:ini.valor||0,data:ini.data||"",lanc:meus,saldo};
    });
  return itens;
};

function SaldosIniciais({itens,onSave,onClose}){
  const[d,setD]=useState(()=>Object.fromEntries(itens.map(i=>{
    // sugestão: começo do ciclo do primeiro lançamento, para nenhum aporte ficar de fora
    const c=cicloDaData(i.lanc.map(l=>l.e.data||"").filter(Boolean).sort()[0]);
    return[i.id,{valor:i.inicial,data:i.data||(c?`${c.ano}-${String(c.mi+1).padStart(2,"0")}-15`:hojeLocal())}];
  })));
  const set=(id,k,v)=>setD(p=>({...p,[id]:{...p[id],[k]:v}}));
  return(<Janela titulo="Saldo inicial" onClose={onClose}>
    <p className="muted">Quanto você já tinha investido e em que data. Os lançamentos feitos a partir dessa data somam em cima; os anteriores não, porque já estão nesse saldo.</p>
    <form style={{display:"contents"}} onSubmit={e=>{e.preventDefault();onSave(d);}}>
      {itens.map(i=>(<div className="fgrid" key={i.id}>
        <b className="w" style={{fontWeight:600}}>{i.nome}</b>
        <label style={{display:"flex",flexDirection:"column",gap:5}}><span style={LBL}>Saldo (R$)</span><MoneyInput value={d[i.id].valor} zeroVazio onCommit={v=>set(i.id,"valor",Math.abs(v))} inputStyle={CAMPO}/></label>
        <Inp label="Nesta data" type="date" value={d[i.id].data} onChange={v=>set(i.id,"data",v)}/>
      </div>))}
      <div className="dlg-f"><span/><div style={{display:"flex",gap:8}}><Btn variant="ghost" onClick={onClose}>Cancelar</Btn><Btn type="submit" disabled={Object.values(d).some(x=>x.valor&&!x.data)}>Salvar</Btn></div></div>
    </form>
  </Janela>);
}

function TabInvest({extrato,categorias,config,setConfig,ano,setAno,anos,abrirMes,setTab}){
  const[sel,setSel]=useState("");
  const[editar,setEditar]=useState(false);
  const[foco,setFoco]=useState(null);
  const cat=catInvest(categorias,config);
  if(!cat)return(<><div className="head"><h1>Investimentos</h1></div><Card><div className="empty">Crie uma categoria de despesa chamada Investimento para acompanhar por aqui.<br/><button className="link" onClick={()=>setTab("cadastro")}>Abrir Cadastro</button></div></Card></>);
  const itens=calcInvest(extrato,cat,config),vis=itens.some(i=>i.id===sel)?itens.filter(i=>i.id===sel):itens;
  const lanc=vis.flatMap(i=>i.lanc);
  const soma=(l,f)=>l.filter(f).reduce((s,x)=>s+Math.abs(x.v),0);
  const at=cicloAtual(),refAt=refCiclo(at.mi,at.ano),ultRef=Math.max(refAt,...lanc.map(l=>l.ref??-1));
  const saldoEm=ref=>{const s=vis.map(i=>i.saldo(ref));return s.includes(null)?null:s.reduce((a,b)=>a+b,0);};
  const total=saldoEm(),inicial=vis.reduce((s,i)=>s+i.inicial,0);
  // cada tipo com a sua cor fixa; com mais de três, os dois maiores e "Outros"
  const somaAp=i=>soma(i.lanc,x=>x.v>0),porValor=itens.slice().sort((a,b)=>somaAp(b)-somaAp(a));
  const partes=(itens.length<=3?itens.map(i=>({id:i.id,nome:i.nome,itens:[i]})):[...porValor.slice(0,2).map(i=>({id:i.id,nome:i.nome,itens:[i]})),{id:"outros",nome:"Outros",itens:porValor.slice(2)}])
    .map((p,k)=>({...p,cor:`var(--inv${k?k+1:""})`,lanc:p.itens.filter(i=>vis.includes(i)).flatMap(i=>i.lanc)}));
  const meses=MONTHS.map((nome,mi)=>{
    const ref=refCiclo(mi,ano),l=lanc.filter(x=>x.ref===ref),{start,end}=getCiclo(mi,ano),dm=d=>d.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"});
    const ap=soma(l,x=>x.v>0),rg=soma(l,x=>x.v<0);
    const por=partes.map(p=>soma(p.lanc,x=>x.ref===ref&&x.v>0));
    return{nome,mi,ref,por,periodo:`${dm(start)} a ${dm(end)}`,ap,rg,saldo:ref>ultRef?null:saldoEm(ref)};
  });
  const doAno=meses.reduce((s,m)=>s+m.ap,0),rgAno=meses.reduce((s,m)=>s+m.rg,0),comAp=meses.filter(m=>m.ap>0).length;
  const agora=lanc.filter(l=>l.ref===refAt),apAgora=soma(agora,x=>x.v>0),rgAgora=soma(agora,x=>x.v<0);
  const teto=tetoEixo(Math.max(...meses.map(m=>m.ap),1)),f=foco===null?null:meses[foco];
  const ativas=partes.map((p,k)=>({...p,k})).filter(p=>meses.some(m=>m.por[p.k]>0)),abre=ativas.length>1;
  const traco=<span className="muted">–</span>;
  return(<>
    <div className="head"><h1>Investimentos</h1><div className="acts"><SeletorAno ano={ano} setAno={setAno} anos={anos}/><Btn onClick={()=>setEditar(true)}>Saldo inicial</Btn></div></div>
    <section className="card hero">
      <div>
        <span className="muted">Total investido{vis.length===1&&itens.length>1?` em ${vis[0].nome}`:""}</span>
        <div className={"big num "+(total<0?"neg":"")}>{fmt(total)}</div>
        <p className="muted">{inicial?`${fmt(inicial)} de saldo inicial`:"Sem saldo inicial."} {!inicial&&<button className="link" onClick={()=>setEditar(true)}>Informar saldo inicial</button>}</p>
      </div>
      <div className="hero-r"><div className="stats" style={{gridTemplateColumns:"1fr 1fr"}}>
        <Stat label={`Investido em ${MONTHS[at.mi].toLowerCase()}`} value={fmt(apAgora)} sub={rgAgora?`Resgatado ${fmt(rgAgora)}`:"ciclo atual"}/>
        <Stat label={`Investido em ${ano}`} value={fmt(doAno)} sub={rgAno?`Resgatado ${fmt(rgAno)}`:null}/>
        <Stat label="Média por mês" value={fmt(comAp?doAno/comAp:0)} sub={comAp?`${comAp} ${comAp>1?"meses":"mês"} com aporte em ${ano}`:null}/>
      </div></div>
    </section>
    {itens.length>1&&<div className="cards">{itens.map(i=>{const on=sel===i.id;return(<button key={i.id} className="pcard" aria-pressed={on} onClick={()=>setSel(on?"":i.id)}><span>{i.nome}</span><strong className="num">{fmt(i.saldo())}</strong><small>{on?"Mostrando só este":i.inicial?`Inicial ${fmt(i.inicial)}`:"Sem saldo inicial"}</small></button>);})}</div>}
    <Card>
      <div className="card-h"><h2>Quanto foi investido por mês</h2>{abre&&<div className="key">{ativas.map(p=><span key={p.id}><i style={{background:p.cor}}/>{p.nome}</span>)}</div>}</div>
      {!doAno?<div className="empty">Nenhum aporte em {ano}. Lançamentos do extrato na categoria {cat.nome} aparecem aqui.</div>:<>
        <div className="plot" onMouseLeave={()=>setFoco(null)}>
          {[1,.75,.5,.25,0].map(k=><div key={k} className="grid" style={{bottom:`${k*100}%`,borderTopColor:k?undefined:"transparent"}}><span className="num">{eixo(teto*k)}</span></div>)}
          <div className="cols">{meses.map(m=>(<button key={m.mi} className={foco===m.mi?"on":""} aria-label={`${m.nome}: investido ${fmt(m.ap)}${abre?ativas.map(p=>`, ${p.nome} ${fmt(m.por[p.k])}`).join(""):""}`} onMouseEnter={()=>setFoco(m.mi)} onFocus={()=>setFoco(m.mi)} onBlur={()=>setFoco(null)} onClick={()=>setFoco(m.mi)}><span className="pilha">{ativas.filter(p=>m.por[p.k]>0).map(p=><i key={p.id} style={{height:`max(3px,${m.por[p.k]/teto*100}%)`,background:p.cor}}/>)}</span></button>))}</div>
          {f&&<div className="tip num" style={{left:`clamp(70px,${(foco+.5)/12*100}%,calc(100% - 90px))`}}><b>{f.nome}</b>{abre&&ativas.map(p=><div key={p.id}><span>{p.nome}</span><span>{fmt(f.por[p.k])}</span></div>)}<div><span>{abre?"Total do mês":"Investido"}</span><span>{fmt(f.ap)}</span></div>{f.rg>0&&<div><span>Resgatado</span><span>{fmt(f.rg)}</span></div>}{f.saldo!==null&&<div><span>Acumulado</span><span>{fmt(f.saldo)}</span></div>}</div>}
        </div>
        <div className="xax" aria-hidden="true">{MONTHS.map(m=><span key={m}>{m.slice(0,3)}</span>)}</div>
      </>}
    </Card>
    <Card>
      <div className="card-h"><h2>Mês a mês</h2><p>Toque no mês para ver os lançamentos</p></div>
      <div className="rolagem"><table className={"ano"+(abre?" abre":"")}><thead><tr><th>Mês</th>{abre&&ativas.map(p=><th key={p.id}>{p.nome}</th>)}<th>{abre?"Total do mês":"Investido"}</th>{rgAno>0&&<th>Resgatado</th>}<th className="acum">Acumulado</th></tr></thead>
      <tbody>{meses.map(m=>(<tr key={m.mi} className="tr-go"><td><button className="link" onClick={()=>abrirMes(m.mi,cat.id)}>{m.nome}</button><div className="muted" style={{fontSize:12.5,fontWeight:400}}>{m.periodo}</div></td>{abre&&ativas.map(p=><td key={p.id} className="num">{m.por[p.k]?fmtNum(m.por[p.k]):traco}</td>)}<td className="num" style={{fontWeight:600}}>{m.ap?fmtNum(m.ap):traco}{abre&&m.saldo!==null&&<small className="acum-m">acum. {fmtNum(m.saldo)}</small>}</td>{rgAno>0&&<td className="num">{m.rg?fmtNum(m.rg):traco}</td>}<td className="num acum">{m.saldo===null?traco:fmtNum(m.saldo)}</td></tr>))}</tbody>
      {abre&&<tfoot><tr><td style={{fontWeight:600}}>Total de {ano}</td>{ativas.map(p=><td key={p.id} className="num" style={{fontWeight:600}}>{fmtNum(meses.reduce((s,m)=>s+m.por[p.k],0))}</td>)}<td className="num" style={{fontWeight:600}}>{fmtNum(doAno)}</td>{rgAno>0&&<td className="num">{fmtNum(rgAno)}</td>}<td className="acum"/></tr></tfoot>}</table></div>
    </Card>
    {editar&&<SaldosIniciais itens={itens} onClose={()=>setEditar(false)} onSave={s=>{setConfig({...config,catId:cat.id,saldos:{...(config.saldos||{}),...s}});setEditar(false);}}/>}
  </>);
}

// ── TAB CARTÃO — com resumo por categoria ────────────────────────────────────
// ── Formulário de compra parcelada (escopo de módulo) ─────────────────────
function ParceladaForm({cartoes,categorias,mesIni,anoIni,cartaoIni,anos,onSave,onClose}){
  const[cartaoId,setCartaoId]=useState(cartaoIni||"");
  const[descricao,setDescricao]=useState("");
  const[data,setData]=useState(new Date().toISOString().split("T")[0]);
  const[modo,setModo]=useState("total");
  const[valor,setValor]=useState(0);
  const[nParc,setNParc]=useState("2");
  const[parcIni,setParcIni]=useState("1");
  const[mes,setMes]=useState(mesIni);
  const[ano,setAno]=useState(anoIni);
  const[catId,setCatId]=useState("");
  const[subId,setSubId]=useState("");
  const[erro,setErro]=useState("");
  const n=Math.max(parseInt(nParc)||0,0);
  const ini=Math.max(parseInt(parcIni)||1,1);
  const v=Math.abs(valor||0);
  const vParc=modo==="total"?(n>0?Math.round(v/n*100)/100:0):v;
  const vTotal=modo==="total"?v:Math.round(v*n*100)/100;
  const qtdGerar=n>=ini?n-ini+1:0;
  const ultMes=(mes+qtdGerar-1)%12, ultAno=ano+Math.floor((mes+qtdGerar-1)/12);
  const salvar=()=>{
    if(!cartaoId)return setErro("Selecione o cartão.");
    if(!descricao.trim())return setErro("Informe a descrição.");
    if(!v)return setErro("Informe o valor.");
    if(n<2||n>48)return setErro("Número de parcelas entre 2 e 48.");
    if(ini>n)return setErro("A parcela inicial não pode ser maior que o total de parcelas.");
    const grupo="parc_"+Date.now()+String(Math.random()).slice(2,6);
    const linhas=[];
    for(let k=ini;k<=n;k++){
      const off=k-ini;const m=(mes+off)%12;const a=ano+Math.floor((mes+off)/12);
      let val=vParc;
      if(modo==="total"&&k===n)val=Math.round((vTotal-vParc*(n-1))*100)/100; // última absorve o arredondamento
      linhas.push({id:grupo+"_"+k,data,descricao:`${descricao.trim()} (${k}/${n})`,valor:-Math.abs(val),categoriaId:catId,subcategoriaId:subId,cartaoId,mes_fatura:m,ano_fatura:a,grupoParcela:grupo,parcela:k,totalParcelas:n,prevista:off>0});
    }
    onSave(linhas);
  };
  return(<div>
    <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end",marginBottom:12}}>
      <Sel label="Cartão" value={cartaoId} onChange={setCartaoId} options={cartoes.map(c=>({value:c.id,label:`${c.nome} — ${c.banco}`}))} placeholder="Selecione o cartão" style={{minWidth:190}}/>
      <Inp label="Descrição" value={descricao} onChange={setDescricao} placeholder="Ex: Geladeira Magalu" style={{flex:1,minWidth:180}}/>
      <Inp label="Data da compra" type="date" value={data} onChange={setData} style={{minWidth:140}}/>
    </div>
    <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end",marginBottom:12}}>
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        <label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Valor informado é</label>
        <div style={{display:"flex",background:C.surfaceAlt,borderRadius:10,border:`1px solid ${C.border}`,overflow:"hidden"}}>{[["total","Total"],["parcela","Da parcela"]].map(([k,l])=>(<button key={k} onClick={()=>setModo(k)} style={{padding:"8px 14px",border:"none",fontSize:13,fontWeight:700,cursor:"pointer",background:modo===k?C.purple:"transparent",color:modo===k?C.white:C.muted}}>{l}</button>))}</div>
      </div>
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        <label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Valor (R$)</label>
        <MoneyInput value={valor} zeroVazio placeholder="0,00" onCommit={setValor} inputStyle={{background:C.surfaceAlt,border:`1px solid ${C.border}`,borderRadius:10,color:C.text,padding:"8px 13px",fontSize:13,width:130,textAlign:"right"}}/>
      </div>
      <Inp label="Nº de parcelas" type="number" value={nParc} onChange={setNParc} style={{width:110}}/>
      <Inp label="Começar da parcela" type="number" value={parcIni} onChange={setParcIni} style={{width:130}}/>
      <Sel label={ini>1?`Fatura da parcela ${ini}`:"Fatura da 1ª parcela"} value={mes} onChange={x=>setMes(Number(x))} options={MONTHS.map((m,i)=>({value:i,label:m}))} style={{minWidth:150}}/>
      <Sel label="Ano" value={ano} onChange={x=>setAno(Number(x))} options={anos.map(a=>({value:a,label:String(a)}))} style={{minWidth:90}}/>
    </div>
    <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"flex-end",marginBottom:12}}>
      <div style={{display:"flex",flexDirection:"column",gap:4}}>
        <label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Categoria</label>
        <CatSelect catId={catId} subId={subId} onCat={x=>{setCatId(x);setSubId("");}} onSub={setSubId} categorias={categorias} tipoFiltro="despesa"/>
      </div>
    </div>
    {n>=2&&v>0&&qtdGerar>0&&<div style={{fontSize:12,color:C.textMid,marginBottom:12,fontWeight:600}}>
      {n}x de <b>{fmt(vParc)}</b> (total {fmt(vTotal)}) · serão lançadas {qtdGerar} parcela{qtdGerar>1?"s":""}, de <b>{MONTHS[mes].slice(0,3)}/{ano}</b> até <b>{MONTHS[ultMes].slice(0,3)}/{ultAno}</b>
    </div>}
    {erro&&<div style={{fontSize:12,color:C.red,fontWeight:700,marginBottom:10}}>{erro}</div>}
    <div style={{display:"flex",gap:10}}><Btn onClick={salvar}>Lançar parcelas</Btn><Btn onClick={onClose} variant="ghost">Cancelar</Btn></div>
  </div>);
}

// ── Detalhe de uma compra parcelada (escopo de módulo) ────────────────────
function ParcelaDetalhe({linha,fatura,refSel}){
  const grupo=fatura.filter(x=>x.grupoParcela===linha.grupoParcela).sort((a,b)=>(a.parcela||0)-(b.parcela||0));
  const n=linha.totalParcelas||grupo.length;
  const somaConhecida=grupo.reduce((s,x)=>s+Math.abs(x.valor),0);
  const media=grupo.length?somaConhecida/grupo.length:0;
  const faltando=Math.max(n-grupo.length,0); // parcelas anteriores não cadastradas
  const total=somaConhecida+faltando*media;
  const ref=x=>x.ano_fatura*12+x.mes_fatura;
  const pagas=grupo.filter(x=>ref(x)<=refSel);
  const restantes=grupo.filter(x=>ref(x)>refSel);
  const valorPago=pagas.reduce((s,x)=>s+Math.abs(x.valor),0)+faltando*media;
  const valorRest=restantes.reduce((s,x)=>s+Math.abs(x.valor),0);
  const nome=(linha.descricao||"").replace(/\s*\(\d+\/\d+\)\s*$/,"");
  const pct=total>0?valorPago/total*100:0;
  const lbl={fontSize:12.5,color:C.textMid,fontWeight:600};
  const val={fontSize:16,fontWeight:700,fontVariantNumeric:"tabular-nums"};
  return(<div style={{background:C.purplePale,borderRadius:12,padding:"14px 16px"}}>
    <div style={{fontSize:13,fontWeight:700,marginBottom:10}}>{nome} <span style={{color:C.muted,fontWeight:600}}>· {n}x de {fmt(media)}</span></div>
    <div style={{display:"flex",gap:22,flexWrap:"wrap",marginBottom:10}}>
      <div><div style={lbl}>Total da compra</div><div style={{...val,color:C.text}}>{fmt(total)}</div></div>
      <div><div style={lbl}>Até esta fatura</div><div style={{...val,color:C.textMid}}>{fmt(valorPago)}</div><div style={{fontSize:12.5,color:C.muted}}>{pagas.length+faltando} de {n} parcelas</div></div>
      <div><div style={lbl}>Ainda falta</div><div style={{...val,color:C.purple}}>{fmt(valorRest)}</div><div style={{fontSize:12.5,color:C.muted}}>{restantes.length} parcela{restantes.length!==1?"s":""}</div></div>
    </div>
    <div style={{maxWidth:420,marginBottom:10}}><ProgressBar value={pct} max={100} color={C.purple}/></div>
    <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{grupo.map(x=>{const futura=ref(x)>refSel;const atual=x.id===linha.id;return(<span key={x.id} style={{fontSize:12.5,padding:"3px 8px",borderRadius:8,fontWeight:700,whiteSpace:"nowrap",background:atual?C.purple:futura?C.surface:C.purple+"22",color:atual?C.white:futura?C.muted:C.purple,border:`1px solid ${C.purple}44`}}>{x.parcela}/{n} · {MONTHS[x.mes_fatura].slice(0,3)}/{String(x.ano_fatura).slice(2)} · {fmt(Math.abs(x.valor))}</span>);})}</div>
    {faltando>0&&<div style={{fontSize:12.5,color:C.muted,marginTop:8}}>* {faltando} parcela{faltando>1?"s":""} anterior{faltando>1?"es":""} não cadastrada{faltando>1?"s":""} — estimada{faltando>1?"s":""} pelo valor médio.</div>}
  </div>);
}

function TabCartao({extrato,fatura,setFatura,categorias,cartoes,setCartoes}){
  const anoAtual=new Date().getFullYear();
  const[mesSel,setMesSel]=useState(new Date().getMonth());
  const[anoSel,setAnoSel]=useState(anoAtual);
  const[verTodos,setVerTodos]=useState(false);
  const[cartaoSel,setCartaoSel]=useState("todos");
  const[filterCat,setFilterCat]=useState("");
  const[filterSub,setFilterSub]=useState("");
  const[showNovo,setShowNovo]=useState(false);
  const[nomeC,setNomeC]=useState("");
  const[bancoC,setBancoC]=useState("Nubank");
  const[showImp,setShowImp]=useState(false);
  const[impCartao,setImpCartao]=useState("");
  const[impMes,setImpMes]=useState(new Date().getMonth());
  const[impAno,setImpAno]=useState(anoAtual);
  const[msg,setMsg]=useState("");
  const[showParc,setShowParc]=useState(false);
  const[conf,setConf]=useState(null);
  const[busca,setBusca]=useState("");
  const[showFil,setShowFil]=useState(false);
  const[edit,setEdit]=useState(null);

  const salvarParcelada=(linhas)=>{
    setFatura(p=>[...p,...linhas]);
    const f=linhas[0],l=linhas[linhas.length-1];
    setMsg(`${linhas.length} parcela${linhas.length>1?"s":""} lançada${linhas.length>1?"s":""} (${MONTHS[f.mes_fatura].slice(0,3)}/${f.ano_fatura} → ${MONTHS[l.mes_fatura].slice(0,3)}/${l.ano_fatura})`);
    setShowParc(false);
  };

  const daFatura=e=>e.cartaoId===impCartao&&e.mes_fatura===impMes&&e.ano_fatura===impAno;
  const conferir=(csv)=>{
    if(!impCartao){setMsg("!Selecione o cartão antes de importar.");return false;}
    const novos=parseCSVLines(csv).map(e=>({...e,valor:-Math.abs(e.valor),cartaoId:impCartao,mes_fatura:impMes,ano_fatura:impAno}));
    if(!novos.length){setMsg("!Nenhuma linha reconhecida. Confira se cada linha tem data, descrição e valor.");return false;}
    // Repetido só dentro da mesma fatura: parcelas de meses diferentes têm a mesma data e valor
    const sug=criarSugestor(fatura,extrato,categorias,true),ja=fatura.filter(e=>daFatura(e)&&!e.prevista),iguais=marcarRepetidos(novos,ja,"cartaoId");
    const prevs=casarPrevistas(novos.map((n,i)=>iguais[i]?null:n),fatura.filter(e=>daFatura(e)&&e.prevista));
    const quase=acharParecidos(novos.map((n,i)=>iguais[i]||prevs[i]?null:n),ja.filter(e=>!iguais.includes(e))),reps=iguais.map((x,i)=>x||quase[i]);
    const daPrevista=p=>p&&p.categoriaId?{categoriaId:p.categoriaId,subcategoriaId:p.subcategoriaId||""}:null;
    setMsg("");
    setConf({itens:novos.map((e,i)=>({e:{...e,descBanco:e.descricao,...(prevs[i]?{prevId:prevs[i].id}:{})},sug:daPrevista(prevs[i])||sug(e),rep:reps[i],prev:prevs[i]})),ignoradas:csv.trim().split("\n").filter(l=>l.trim()).length-novos.length});
    return true;
  };
  const handleImport=(novos,fora)=>{
    // A linha do banco entra no lugar da parcela prevista, mantendo o nome que você deu
    const usadas=new Set();
    novos=novos.map(({prevId,...n})=>{
      const m=prevId!==undefined&&fatura.find(e=>e.id===prevId);
      if(!m)return n;
      usadas.add(m.id);
      return{...n,descricao:m.descricao||n.descricao,categoriaId:n.categoriaId||m.categoriaId||"",subcategoriaId:n.categoriaId?n.subcategoriaId:m.subcategoriaId||"",grupoParcela:m.grupoParcela,parcela:m.parcela,totalParcelas:m.totalParcelas};
    });
    setFatura(p=>[...p.filter(e=>!usadas.has(e.id)),...novos]);
    setMsg(`${novos.length} lançamentos importados para ${MONTHS[impMes]}/${impAno}!${usadas.size?` ${usadas.size} parcela${usadas.size>1?"s":""} prevista${usadas.size>1?"s":""} substituída${usadas.size>1?"s":""} pelo CSV.`:""}${fora?` ${fora} ficaram de fora.`:""}`);
    setMesSel(impMes);setAnoSel(impAno);setShowImp(false);setConf(null);
  };

  const addCartao=()=>{if(!nomeC.trim())return;setCartoes(p=>[...p,{id:Date.now()+String(Math.random()).slice(2,6),nome:nomeC.trim(),banco:bancoC}]);setNomeC("");setShowNovo(false);};
  const remCartao=id=>{setCartoes(p=>p.filter(c=>c.id!==id));setFatura(p=>p.filter(e=>e.cartaoId!==id));};
  const rem=id=>{
    const e=fatura.find(x=>x.id===id);
    if(e&&e.grupoParcela){
      const futuras=fatura.filter(x=>x.grupoParcela===e.grupoParcela&&x.id!==id&&(x.ano_fatura*12+x.mes_fatura)>(e.ano_fatura*12+e.mes_fatura));
      if(futuras.length&&window.confirm(`Esta é a parcela ${e.parcela}/${e.totalParcelas}. Excluir também as ${futuras.length} parcela${futuras.length>1?"s":""} seguinte${futuras.length>1?"s":""}?\n\nOK = excluir esta e as seguintes\nCancelar = excluir só esta`)){
        const ids=new Set([id,...futuras.map(x=>x.id)]);
        return setFatura(p=>p.filter(x=>!ids.has(x.id)));
      }
    }
    setFatura(p=>p.filter(x=>x.id!==id));
  };
  const anos=useMemo(()=>{const maxA=Math.max(anoAtual+1,...fatura.map(e=>e.ano_fatura||0));return Array.from({length:maxA-anoAtual+2},(_,i)=>anoAtual-1+i);},[fatura,anoAtual]);
  const fatFiltrada=useMemo(()=>{
    let f=verTodos?fatura:fatura.filter(e=>e.mes_fatura===mesSel&&e.ano_fatura===anoSel);
    if(cartaoSel!=="todos")f=f.filter(e=>e.cartaoId===cartaoSel);
    if(filterCat==="__sem__")f=f.filter(e=>!e.categoriaId);
    else if(filterCat){
      f=f.filter(e=>e.categoriaId===filterCat);
      if(filterSub==="__sem__")f=f.filter(e=>!e.subcategoriaId);
      else if(filterSub)f=f.filter(e=>e.subcategoriaId===filterSub);
    }
    const q=semAcento(busca.trim());
    if(q)f=f.filter(e=>semAcento(e.descricao).includes(q)||fmtNum(Math.abs(e.valor)).includes(q));
    return f.slice().sort((a,b)=>(b.data||"")<(a.data||"")?-1:(b.data||"")>(a.data||"")?1:0);
  },[fatura,cartaoSel,mesSel,anoSel,verTodos,filterCat,filterSub,busca]);
  const subsDoFiltro=(categorias.find(c=>c.id===filterCat)||{}).subcategorias||[];
  const totalFat=fatFiltrada.reduce((s,e)=>s+Math.abs(e.valor),0);
  const semCat=fatFiltrada.filter(e=>!e.categoriaId).length;
  const refSel=anoSel*12+mesSel;
  const parcFuturas=fatura.filter(e=>e.grupoParcela&&(e.ano_fatura*12+e.mes_fatura)>refSel&&(cartaoSel==="todos"||e.cartaoId===cartaoSel));
  const totalFuturo=parcFuturas.reduce((s,e)=>s+Math.abs(e.valor),0);
  const proxFat=parcFuturas.filter(e=>(e.ano_fatura*12+e.mes_fatura)===refSel+1).reduce((s,e)=>s+Math.abs(e.valor),0);
  const resumoCartoes=cartoes.map(c=>{const linhas=(verTodos?fatura:fatura.filter(e=>e.mes_fatura===mesSel&&e.ano_fatura===anoSel)).filter(e=>e.cartaoId===c.id);return{...c,total:linhas.reduce((s,e)=>s+Math.abs(e.valor),0),qtd:linhas.length};});

  // Resumo por categoria + subcategoria da fatura filtrada
  const resumoCat=useMemo(()=>{
    const mapa={};
    fatFiltrada.forEach(e=>{
      const cat=categorias.find(c=>c.id===e.categoriaId);
      const key=e.categoriaId||"__sem__";
      const label=cat?cat.nome:"Sem categoria";
      const cor=cat?cat.cor:C.muted;
      const subs=cat?.subcategorias||[];
      if(!mapa[key])mapa[key]={key,label,cor,total:0,qtd:0,subs:{},subcategorias:subs};
      mapa[key].total+=Math.abs(e.valor);
      mapa[key].qtd++;
      if(e.subcategoriaId){
        const sub=subs.find(s=>s.id===e.subcategoriaId);
        const sk=e.subcategoriaId;
        if(!mapa[key].subs[sk])mapa[key].subs[sk]={label:sub?sub.nome:e.subcategoriaId,total:0,qtd:0};
        mapa[key].subs[sk].total+=Math.abs(e.valor);
        mapa[key].subs[sk].qtd++;
      }
    });
    return Object.values(mapa).sort((a,b)=>b.total-a.total);
  },[fatFiltrada,categorias]);
  const[catExpanded,setCatExpanded]=useState({});
  const toggleCatExp=id=>setCatExpanded(p=>({...p,[id]:!p[id]}));

  const novo=()=>setEdit({novo:true,item:{id:Date.now()+Math.random(),data:hojeLocal(),descricao:"",valor:0,categoriaId:"",subcategoriaId:"",cartaoId:cartaoSel!=="todos"?cartaoSel:(cartoes.length===1?cartoes[0].id:""),mes_fatura:mesSel,ano_fatura:anoSel}});
  const nomeCartao=id=>cartoes.find(c=>c.id===id)?.nome||"Sem cartão";
  const maxCat=Math.max(...resumoCat.map(c=>c.total),1);
  const filtrado=filterCat||cartaoSel!=="todos"||busca;
  return(<>
    <div className="head">{verTodos?<h1>Todas as faturas</h1>:<PassoMes mes={mesSel} ano={anoSel} ir={(m,a)=>{setMesSel(m);setAnoSel(a);}}/>}
      <div className="acts"><Btn onClick={()=>{setImpMes(mesSel);setImpAno(anoSel);setShowImp(true);setMsg("");}} variant="ghost">Importar CSV</Btn><Btn onClick={()=>{setShowParc(true);setMsg("");}} variant="ghost">Compra parcelada</Btn><Btn onClick={novo}>Nova compra</Btn></div></div>
    {msg&&!showImp&&<div role="status" className={"msg"+(msg[0]==="!"?" bad":"")}>{msg.replace(/^!/,"")}</div>}
    <Card><div className="stats">
      <Stat label={verTodos?"Total de todas as faturas":`Fatura de ${MONTHS[mesSel].toLowerCase()}`} value={fmt(totalFat)} sub={filtrado?"Com os filtros aplicados":null}/>
      {!verTodos&&<Stat label="Parcelas nas próximas faturas" value={fmt(totalFuturo)} sub={totalFuturo>0?`${fmt(proxFat)} em ${MONTHS[(mesSel+1)%12].toLowerCase()}`:"Nenhuma"}/>}
      <Stat label="Sem categoria" value={semCat} sub={semCat?"Escolha direto na lista":"Tudo categorizado"}/>
    </div></Card>
    <div className="cards">
      {resumoCartoes.map(c=>{const on=cartaoSel===c.id;return(<button key={c.id} className="pcard" aria-pressed={on} onClick={()=>setCartaoSel(on?"todos":c.id)}><span><i style={{background:BANK_COLORS[c.banco]||C.accent}}/>{c.nome}</span><strong className="num">{fmt(c.total)}</strong><small>{on?"Mostrando só este cartão":`${c.qtd} compra${c.qtd!==1?"s":""}`}</small></button>);})}
      <button className="pcard" style={{borderStyle:"dashed"}} onClick={()=>setShowNovo(true)}><span>Cartões</span><strong style={{fontSize:16,color:C.accent}}>Gerenciar</strong><small>Adicionar ou remover</small></button>
    </div>
    <div className="tools">
      <input className="search" type="search" aria-label="Buscar compra" placeholder="Buscar por descrição ou valor" value={busca} onChange={e=>setBusca(e.target.value)}/>
      <Btn variant={showFil||filterCat||verTodos?"soft":"ghost"} onClick={()=>setShowFil(!showFil)}>Filtros</Btn>
      {(filtrado||verTodos)&&<Btn variant="ghost" onClick={()=>{setFilterCat("");setFilterSub("");setCartaoSel("todos");setBusca("");setVerTodos(false);}}>Limpar</Btn>}
    </div>
    {showFil&&<Card><div className="filters">
      <Sel label="Período" value={verTodos?"t":"f"} onChange={v=>setVerTodos(v==="t")} options={[{value:"f",label:"Uma fatura"},{value:"t",label:"Todas as faturas"}]}/>
      <Sel label="Categoria" value={filterCat} onChange={v=>{setFilterCat(v);setFilterSub("");}} options={[{value:"__sem__",label:"Sem categoria"},...categorias.filter(c=>c.tipo==="despesa").map(c=>({value:c.id,label:c.nome}))]} placeholder="Todas as categorias"/>
      {subsDoFiltro.length>0&&<Sel label="Subcategoria" value={filterSub} onChange={setFilterSub} options={[...subsDoFiltro.map(s=>({value:s.id,label:s.nome})),{value:"__sem__",label:"Sem subcategoria"}]} placeholder="Todas"/>}
    </div></Card>}
    <div className="two">
      <section className="card" style={{padding:0,overflow:"hidden"}}>
        <div className="card-h" style={{padding:"20px 22px 0",marginBottom:12}}><h2>{fatFiltrada.length} compra{fatFiltrada.length!==1?"s":""}</h2></div>
        <ListaLanc key={[busca,mesSel,anoSel,verTodos,cartaoSel].join("|")} cartao itens={fatFiltrada} categorias={categorias} onAbrir={e=>setEdit({item:e})} onCat={(id,m)=>setFatura(p=>p.map(e=>e.id===id?{...e,...m}:e))}
          origem={e=>verTodos&&e.mes_fatura!==undefined?`${nomeCartao(e.cartaoId)}, ${MONTHS[e.mes_fatura].slice(0,3)}/${String(e.ano_fatura).slice(2)}`:nomeCartao(e.cartaoId)}
          vazio={!cartoes.length?"Cadastre um cartão em Gerenciar para começar.":filtrado?"Nenhuma compra com esses filtros.":"Nenhuma compra nesta fatura."}/>
      </section>
      {resumoCat.length>0&&<Card><div className="card-h"><h2>Gastos por categoria</h2></div><div className="bars">{resumoCat.map(c=>{
        const subs=Object.entries(c.subs).sort((a,b)=>b[1].total-a[1].total),ab=catExpanded[c.key],T=subs.length?"button":"div";
        return(<div key={c.key}>
          <T className="barrow" {...(subs.length?{onClick:()=>toggleCatExp(c.key),"aria-expanded":!!ab}:{})}><span className="nm">{c.label} {subs.length>0&&<Icone n="baixo" t={14} className={"chev"+(ab?" open":"")}/>}</span><span className="vl num">{fmt(c.total)} <small>{Math.round(c.total/(totalFat||1)*100)}%</small></span><div className="track"><i style={{width:`${c.total/maxCat*100}%`}}/></div></T>
          {ab&&<div style={{padding:"8px 0 2px 14px",display:"flex",flexDirection:"column",gap:5}}>{subs.map(([k,s])=><div key={k} className="muted" style={{display:"flex",justifyContent:"space-between",gap:10,fontSize:13}}><span>{s.label}</span><span className="num">{fmt(s.total)}</span></div>)}</div>}
        </div>);
      })}</div></Card>}
    </div>
    {showNovo&&<Janela titulo="Cartões" onClose={()=>setShowNovo(false)}>
      {cartoes.map(c=>{const q=fatura.filter(e=>e.cartaoId===c.id).length;return(<div key={c.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><div><b style={{fontWeight:600}}>{c.nome}</b><div className="muted" style={{fontSize:13}}>{c.banco} · {q} compra{q!==1?"s":""} em todas as faturas</div></div><BotaoExcluir texto="Remover" onClick={()=>remCartao(c.id)}/></div>);})}
      {cartoes.length>0&&<p className="muted" style={{fontSize:13}}>Remover um cartão apaga também todas as compras dele.</p>}
      <div className="fgrid" style={cartoes.length?{borderTop:`1px solid ${C.border}`,paddingTop:16}:{}}><Inp label="Nome do novo cartão" value={nomeC} onChange={setNomeC} placeholder="Ex.: Nubank principal"/><Sel label="Banco" value={bancoC} onChange={setBancoC} options={BANKS.map(b=>({value:b,label:b}))}/></div>
      <Btn onClick={addCartao} disabled={!nomeC.trim()}>Adicionar cartão</Btn>
    </Janela>}
    {showParc&&<Janela titulo="Compra parcelada" onClose={()=>setShowParc(false)}>{cartoes.length?<ParceladaForm cartoes={cartoes} categorias={categorias} mesIni={mesSel} anoIni={anoSel} cartaoIni={cartaoSel!=="todos"?cartaoSel:""} anos={Array.from({length:6},(_,i)=>anoAtual-1+i)} onSave={salvarParcelada} onClose={()=>setShowParc(false)}/>:<div className="msg bad">Cadastre um cartão primeiro.</div>}</Janela>}
    {showImp&&<Janela titulo={conf?"Conferir antes de importar":"Importar fatura"} larga={!!conf} onClose={()=>{if(conf&&!window.confirm("Fechar sem importar?"))return;setShowImp(false);setConf(null);}}>
      {conf&&<ConferirImport cartao itens={conf.itens} ignoradas={conf.ignoradas} categorias={categorias} bancos={[]} onConfirm={handleImport} onVoltar={()=>setConf(null)}/>}
      <CsvImportBox oculto={!!conf} dica="Cole o CSV da fatura. As compras entram na fatura escolhida abaixo, e não pela data." placeholder={"01/06,iFood,-89.90\n03/06,Uber,-32.50\n10/06,Amazon 1/3,-150.00"} onImport={conferir} onClose={()=>setShowImp(false)}
        extra={<div className="fgrid"><Sel label="Cartão" value={impCartao} onChange={setImpCartao} options={cartoes.map(c=>({value:c.id,label:c.nome}))} placeholder="Selecione o cartão" style={{gridColumn:"1/-1"}}/><Sel label="Mês da fatura" value={impMes} onChange={v=>setImpMes(Number(v))} options={MONTHS.map((m,i)=>({value:i,label:m}))}/><Sel label="Ano" value={impAno} onChange={v=>setImpAno(Number(v))} options={anos.map(a=>({value:a,label:String(a)}))}/></div>}/>
      {msg[0]==="!"&&<div role="alert" className="msg bad">{msg.slice(1)}</div>}
    </Janela>}
    {edit&&<EditorLanc key={edit.item.id} cartao item={edit.item} novo={edit.novo} categorias={categorias} cartoes={cartoes} anos={anos} onSave={d=>{setFatura(p=>edit.novo?[...p,d]:p.map(e=>e.id===d.id?d:e));setEdit(null);}} onDelete={()=>{rem(edit.item.id);setEdit(null);}} onClose={()=>setEdit(null)}>
      {edit.item.grupoParcela&&<ParcelaDetalhe linha={edit.item} fatura={fatura} refSel={edit.item.ano_fatura*12+edit.item.mes_fatura}/>}
    </EditorLanc>}
  </>);
}

function TabCadastro({categorias,setCategorias,bancos,setBancos,allData,restore}){
  const[nome,setNome]=useState(""),[ tipo,setTipo]=useState("despesa"),[cor,setCor]=useState("#D96B8A");
  const[nomeBanco,setNomeBanco]=useState(""),[ bancoBanco,setBancoBanco]=useState("Nubank");
  const[saldoIni,setSaldoIni]=useState(""),[ dataIni,setDataIni]=useState(new Date().toISOString().split("T")[0]);
  const CORES=["#D96B8A","#F4A7BC","#9B7EC8","#5A9E7C","#C9924A","#56CCF2","#D96B6B","#B8969F","#7DBFAD","#E8A598"];
  const addCat=()=>{if(!nome.trim())return;setCategorias(p=>[...p,{id:Date.now()+String(Math.random()).slice(2,6),nome:nome.trim(),tipo,cor}]);setNome("");};
  const remCat=id=>window.confirm("Remover esta categoria? Os lançamentos dela ficam sem categoria válida.")&&setCategorias(p=>p.filter(c=>c.id!==id));
  const addBanco=()=>{if(!nomeBanco.trim())return;setBancos(p=>[...p,{id:Date.now()+String(Math.random()).slice(2,6),nome:nomeBanco.trim(),banco:bancoBanco,saldoInicial:parseNum(saldoIni),dataInicial:dataIni}]);setNomeBanco("");setSaldoIni("");};
  const remBanco=id=>window.confirm("Remover esta conta? Os lançamentos dela continuam no extrato, mas sem conta.")&&setBancos(p=>p.filter(b=>b.id!==id));
  const updBanco=(id,f,v)=>setBancos(p=>p.map(b=>b.id===id?{...b,[f]:f==="saldoInicial"?parseNum(v):v}:b));
  const fileRef=useRef(null);
  const exportBackup=()=>{
    try{
      const blob=new Blob([JSON.stringify(allData,null,2)],{type:"application/json"});
      const url=URL.createObjectURL(blob);
      const a=document.createElement("a");
      const d=new Date();
      const stamp=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
      a.href=url;a.download=`meu-financeiro-backup-${stamp}.json`;
      document.body.appendChild(a);a.click();document.body.removeChild(a);
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(err){window.alert("Não foi possível gerar o backup.");}
  };
  const importBackup=(e)=>{
    const file=e.target.files&&e.target.files[0];
    if(!file){return;}
    const reader=new FileReader();
    reader.onload=()=>{
      try{
        const d=JSON.parse(reader.result);
        if(window.confirm("Restaurar este backup vai SUBSTITUIR todos os dados atuais. Deseja continuar?")){
          restore(d);
          window.alert("Backup restaurado com sucesso!");
        }
      }catch(err){window.alert("Arquivo de backup inválido.");}
      e.target.value="";
    };
    reader.readAsText(file);
  };
  return(<><div className="head"><h1>Cadastro</h1></div><div className="col" style={{maxWidth:760}}>
    <Card>
      <div style={{fontSize:14,fontWeight:700,marginBottom:6}}>Backup dos dados</div>
      <div style={{fontSize:12,color:C.textMid,marginBottom:14,lineHeight:1.5}}>Exporte um arquivo com tudo (lançamentos, categorias, previsões, bancos) para guardar no seu computador. Se um dia precisar, importe esse arquivo para restaurar tudo de volta. Vale exportar de vez em quando.</div>
      <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
        <Btn onClick={exportBackup} variant="success">Exportar backup</Btn>
        <Btn onClick={()=>fileRef.current&&fileRef.current.click()} variant="soft">Importar backup</Btn>
        <input ref={fileRef} type="file" accept="application/json,.json" onChange={importBackup} style={{display:"none"}}/>
      </div>
    </Card>
    <Card>
      <div style={{fontSize:14,fontWeight:700,marginBottom:14}}>Cadastrar conta bancária</div>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"flex-end"}}>
        <Inp label="Nome da conta" value={nomeBanco} onChange={setNomeBanco} placeholder="Ex: Nubank Pessoal" style={{flex:2,minWidth:160}}/>
        <Sel label="Banco" value={bancoBanco} onChange={setBancoBanco} options={BANKS.map(b=>({value:b,label:b}))} style={{minWidth:140}}/>
        <div style={{display:"flex",flexDirection:"column",gap:4,minWidth:130}}>
          <label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Saldo inicial (R$)</label>
          <MoneyInput value={saldoIni} zeroVazio onCommit={setSaldoIni} inputStyle={{background:C.surfaceAlt,border:`1px solid ${C.border}`,borderRadius:10,color:C.text,padding:"8px 13px",fontSize:13,width:"100%",textAlign:"right"}}/>
        </div>
        <Inp label="Data do saldo inicial" type="date" value={dataIni} onChange={setDataIni} style={{minWidth:160}}/>
        <Btn onClick={addBanco}>Adicionar</Btn>
      </div>
      {bancos.length>0&&(<div style={{marginTop:16,display:"flex",flexDirection:"column",gap:10}}>
        {bancos.map(b=>{const bc=BANK_COLORS[b.banco]||C.accent;return(<div key={b.id} style={{border:`1px solid ${C.border}`,borderRadius:12,padding:"14px 16px",position:"relative",overflow:"hidden"}}>
          <div style={{position:"absolute",top:0,left:0,bottom:0,width:4,background:bc,borderRadius:"4px 0 0 4px"}}/>
          <div style={{paddingLeft:12}}>
            <div style={{display:"flex",alignItems:"center",gap:10,marginBottom:10,flexWrap:"wrap"}}>
              <span style={{fontWeight:700,fontSize:13}}>{b.nome}</span><Badge color={bc}>{b.banco}</Badge>
              <button onClick={()=>remBanco(b.id)} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:12,marginLeft:"auto"}}>✕ remover</button>
            </div>
            <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"flex-end"}}>
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                <label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Saldo Inicial (R$)</label>
                <MoneyInput value={b.saldoInicial||0} zeroVazio onCommit={v=>updBanco(b.id,"saldoInicial",v)} inputStyle={{background:C.surfaceAlt,border:`1px solid ${C.border}`,borderRadius:8,color:C.text,padding:"6px 10px",fontSize:13,width:140,textAlign:"right"}}/>
              </div>
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                <label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Data do Saldo Inicial</label>
                <input type="date" value={b.dataInicial||""} onChange={e=>updBanco(b.id,"dataInicial",e.target.value)} style={{background:C.surfaceAlt,border:`1px solid ${C.border}`,borderRadius:8,color:C.text,padding:"6px 10px",fontSize:13,outline:"none"}}/>
              </div>
              <div style={{fontSize:12.5,color:C.muted,fontWeight:600,paddingBottom:6}}>Saldo atual calculado automaticamente pelo extrato.</div>
              <label style={{display:"flex",gap:8,alignItems:"center",fontSize:12.5,fontWeight:600,color:C.textMid,cursor:"pointer",flexBasis:"100%"}}><input type="checkbox" checked={ehReserva(b)} onChange={e=>updBanco(b.id,"foraDoTotal",e.target.checked)}/>É uma reserva: não somar no saldo das contas</label>
            </div>
          </div>
        </div>);})}
      </div>)}
    </Card>
    <Card>
      <div style={{fontSize:14,fontWeight:700,marginBottom:14}}>Nova categoria</div>
      <div style={{display:"flex",gap:12,flexWrap:"wrap",alignItems:"flex-end"}}>
        <Inp label="Nome" value={nome} onChange={setNome} placeholder="Ex: Alimentação" style={{flex:2,minWidth:160}}/>
        <Sel label="Tipo" value={tipo} onChange={setTipo} options={[{value:"despesa",label:"Despesa"},{value:"receita",label:"Receita"}]} style={{flex:1,minWidth:130}}/>
        <div style={{display:"flex",flexDirection:"column",gap:4}}><label style={{fontSize:12.5,color:C.textMid,fontWeight:600}}>Cor</label><div style={{display:"flex",gap:5,flexWrap:"wrap"}}>{CORES.map(c=><div key={c} onClick={()=>setCor(c)} style={{width:22,height:22,borderRadius:"50%",background:c,cursor:"pointer",border:cor===c?`3px solid ${C.text}`:"3px solid transparent",boxShadow:cor===c?"0 0 0 1.5px white inset":"none"}}/>)}</div></div>
        <Btn onClick={addCat}>Adicionar</Btn>
      </div>
    </Card>
    {["receita","despesa"].map(t=>{
      const cats=categorias.filter(c=>c.tipo===t);
      return(<Card key={t} style={{padding:0}}>
        <STitle right={<Badge color={t==="receita"?C.green:C.red}>{cats.length}</Badge>}>{t==="receita"?"Categorias de receita":"Categorias de despesa"}</STitle>
        {cats.length===0?<div style={{padding:"16px 18px",color:C.muted,fontSize:13}}>Nenhuma categoria cadastrada.</div>
        :<div>{cats.map(c=>{
          const subs=c.subcategorias||[];
          return(<div key={c.id} style={{borderBottom:`1px solid ${C.borderLight}`}}>
            <div style={{display:"flex",alignItems:"center",gap:10,padding:"10px 16px"}}>
              <span style={{display:"inline-block",width:12,height:12,borderRadius:"50%",background:c.cor,flexShrink:0}}/>
              <span style={{fontWeight:700,flex:1}}>{c.nome}</span>
              <SubcatAdder catId={c.id} setCategorias={setCategorias}/>
              <button onClick={()=>remCat(c.id)} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:12}}>✕</button>
            </div>
            {subs.length>0&&(<div style={{paddingLeft:36,paddingBottom:8,display:"flex",flexWrap:"wrap",gap:6}}>
              {subs.map(s=>(<span key={s.id} style={{display:"inline-flex",alignItems:"center",gap:5,background:c.cor+"18",border:`1px solid ${c.cor}44`,borderRadius:99,padding:"2px 10px",fontSize:12.5,color:c.cor,fontWeight:600}}>
                {s.nome}
                <button onClick={()=>setCategorias(p=>p.map(x=>x.id===c.id?{...x,subcategorias:(x.subcategorias||[]).filter(z=>z.id!==s.id)}:x))} style={{background:"none",border:"none",color:c.cor+"88",cursor:"pointer",fontSize:12.5,padding:0,lineHeight:1}}>✕</button>
              </span>))}
            </div>)}
          </div>);
        })}</div>}
      </Card>);
    })}
  </div></>);
}

function SubcatAdder({catId,setCategorias}){
  const[show,setShow]=useState(false);
  const[nome,setNome]=useState("");
  const add=()=>{
    if(!nome.trim())return;
    setCategorias(p=>p.map(c=>c.id===catId?{...c,subcategorias:[...(c.subcategorias||[]),{id:Date.now()+String(Math.random()).slice(2,6),nome:nome.trim()}]}:c));
    setNome("");setShow(false);
  };
  if(!show)return(<button onClick={()=>setShow(true)} style={{background:C.accentPale,border:`1px solid ${C.accentLight}`,borderRadius:8,color:C.accent,cursor:"pointer",fontSize:12.5,padding:"2px 8px",fontWeight:700}}>+ sub</button>);
  return(<div style={{display:"flex",gap:4,alignItems:"center"}}>
    <input value={nome} onChange={e=>setNome(e.target.value)} onKeyDown={e=>e.key==="Enter"&&add()} placeholder="Nome da subcategoria" autoFocus style={{background:C.surfaceAlt,border:`1px solid ${C.accentLight}`,borderRadius:8,padding:"3px 8px",fontSize:12,outline:"none",width:160}}/>
    <button onClick={add} style={{background:C.greenPale,border:`1px solid ${C.green}55`,borderRadius:8,color:C.green,cursor:"pointer",fontSize:12.5,padding:"3px 8px",fontWeight:700}}>✓</button>
    <button onClick={()=>setShow(false)} style={{background:"none",border:"none",color:C.muted,cursor:"pointer",fontSize:12}}>✕</button>
  </div>);
}

const TABS=[{id:"inicio",label:"Início"},{id:"mensal",label:"Mensal"},{id:"extrato",label:"Extrato"},{id:"cartao",label:"Cartão"},{id:"invest",label:"Investimentos",curto:"Investir"},{id:"anual",label:"Anual"}];
const DEFAULT_CATS=[{id:"1",nome:"Salário",tipo:"receita",cor:"#5A9E7C"},{id:"2",nome:"Freelance",tipo:"receita",cor:"#9B7EC8"},{id:"3",nome:"Alimentação",tipo:"despesa",cor:"#C9924A"},{id:"4",nome:"Moradia",tipo:"despesa",cor:"#D96B8A"},{id:"5",nome:"Transporte",tipo:"despesa",cor:"#7DBFAD"},{id:"6",nome:"Saúde",tipo:"despesa",cor:"#D96B6B"},{id:"7",nome:"Lazer",tipo:"despesa",cor:"#B8969F"}];

const TelaCentral=({children})=><div style={{minHeight:"100vh",background:C.bg,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:16,padding:24,textAlign:"center"}}><i style={{width:22,height:22,borderRadius:"50%",background:C.accent}}/>{children}</div>;

function App({user}){
  const[loaded,setLoaded]=useState(false);
  const[syncStatus,setSyncStatus]=useState("carregando");
  const[tab,setTabRaw]=useState(()=>window._finTela?.v||"inicio");
  const[planejar,setPlanejar]=useState(()=>window._finTela?.x==="planejar");
  const[soSemCat,setSoSemCat]=useState(()=>window._finTela?.x==="semcat");
  const[catIni,setCatIni]=useState("");
  const setTab=(t,extra)=>{setTabRaw(t);setPlanejar(extra==="planejar");setSoSemCat(extra==="semcat");setCatIni(extra?.cat||"");window.scrollTo(0,0);};
  const[categorias,setCategorias]=useState(DEFAULT_CATS);
  const[bancos,setBancos]=useState([]);
  const[cartoes,setCartoes]=useState([]);
  const[extrato,setExtrato]=useState([]);
  const[fatura,setFatura]=useState([]);
  const[orcData,setOrcData]=useState({});
  const[invest,setInvest]=useState({});
  const[mesSel,setMesSel]=useState(()=>cicloAtual().mi);
  const[ano,setAno]=useState(()=>cicloAtual().ano);
  const[erroCarga,setErroCarga]=useState("");
  const payloadRef=useRef(null),baseRef=useRef(null),syncRef=useRef(null);

  // Calcula saldo atual de cada banco
  // Regras:
  // - Lançamentos normais: somam diretamente ao banco (valor +/-)
  // - Transferência saindo (categoriaId===CAT_TRANSF, bancoId===X): valor negativo já debita X
  // - Transferência chegando (transferenciaParaId===Y): credita Y com o valor absoluto
  const calcSaldoBanco=useMemo(()=>{
    const map={};
    bancos.forEach(b=>{ map[b.id]=b.saldoInicial||0; });
    extrato.forEach(e=>{
      const dataIni=bancos.find(b=>b.id===e.bancoId)?.dataInicial||"";
      if(dataIni&&e.data&&e.data<dataIni)return;
      // debita do banco de origem (seja transferência ou gasto normal)
      if(e.bancoId&&map[e.bancoId]!==undefined){
        map[e.bancoId]+=e.valor;
      }
      // credita no banco destino quando é transferência
      if(e.categoriaId===CAT_TRANSF&&e.transferenciaParaId&&map[e.transferenciaParaId]!==undefined){
        const dataIniDest=bancos.find(b=>b.id===e.transferenciaParaId)?.dataInicial||"";
        if(!dataIniDest||!e.data||e.data>=dataIniDest){
          map[e.transferenciaParaId]+=Math.abs(e.valor);
        }
      }
    });
    return map;
  },[bancos,extrato]);

  const saldoTotal=bancos.reduce((s,b)=>ehReserva(b)?s:s+(calcSaldoBanco[b.id]||0),0);
  const anos=useMemo(()=>anosDisponiveis(extrato,orcData),[extrato,orcData]);
  const saveTimer=useRef(null);
  const restoreBackup=(d)=>{
    if(!d)return;
    if(d.categorias)setCategorias(d.categorias);
    setBancos(d.bancos||[]);setCartoes(d.cartoes||[]);
    setExtrato(d.extrato||[]);setFatura(d.fatura||[]);
    setOrcData(d.orcData||{});
    if(d.invest)setInvest(d.invest); // backups antigos não têm este campo: mantém o atual
  };

  useEffect(()=>{
    const local=loadLocal();
    const apply=(d)=>{
      if(!d)return;
      if(d.categorias)setCategorias(d.categorias);
      if(d.bancos)setBancos(d.bancos);
      if(d.cartoes)setCartoes(d.cartoes);
      if(d.extrato)setExtrato(d.extrato);
      if(d.fatura)setFatura(d.fatura);
      if(d.orcData)setOrcData(d.orcData);
      if(d.invest)setInvest(d.invest);
    };
    loadAll().then(cloud=>{
      baseRef.current=cloud;
      // Se a nuvem veio vazia mas existe backup local com dados, recupera do backup
      const src=(!hasData(cloud)&&hasData(local))?local:cloud;
      apply(src);
      setLoaded(true);setSyncStatus("ok");
    }).catch(err=>{
      // Falha ao LER da nuvem: não abre o app nem liga o salvamento,
      // pra nunca gravar em branco por cima dos dados que estão na nuvem.
      setErroCarga(err&&err.code==="permission-denied"?"permissao":"conexao");
      setSyncStatus("erro");
    });
  },[]);

  useEffect(()=>{
    if(!loaded)return;
    const payload={categorias,bancos,cartoes,extrato,fatura,orcData,invest};
    payloadRef.current=payload;
    saveLocal(payload);
    clearTimeout(saveTimer.current);saveTimer.current=null;
    if(igual(payload,baseRef.current)){if(!syncRef.current)setSyncStatus("ok");return;} // nada novo para gravar
    setSyncStatus("salvando");
    saveTimer.current=setTimeout(salvar,1200);
  },[categorias,bancos,cartoes,extrato,fatura,orcData,invest,loaded]);

  // Uma sincronização por vez: junta com a nuvem, grava se precisar e traz para a tela o que veio de outro aparelho
  const sincronizar=()=>{
    if(!payloadRef.current)return Promise.resolve();
    if(!syncRef.current)syncRef.current=(async()=>{
      for(let i=0;i<5;i++){
        const aqui=payloadRef.current,final=await syncAll(baseRef.current,aqui);
        baseRef.current=final;
        const agora=payloadRef.current,tela=juntar3(aqui,agora,final); // inclui o que foi digitado durante a gravação
        if(!igual(tela,agora)){payloadRef.current=tela;restoreBackup(tela);}
        if(igual(tela,final))return;
      }
    })().finally(()=>{syncRef.current=null;});
    return syncRef.current;
  };
  const salvar=()=>{clearTimeout(saveTimer.current);saveTimer.current=null;return sincronizar().then(()=>setSyncStatus("ok")).catch(()=>{setSyncStatus("erro");clearTimeout(saveTimer.current);saveTimer.current=setTimeout(salvar,15000);});};
  const salvarRef=useRef(null);salvarRef.current=salvar;
  useEffect(()=>{
    if(!loaded)return;
    const parar=window._fbWatch(d=>{if(!igual(d,baseRef.current)&&!saveTimer.current)salvarRef.current();});
    const ver=()=>{if(document.visibilityState==="visible"||saveTimer.current)salvarRef.current();},rede=()=>salvarRef.current();
    document.addEventListener("visibilitychange",ver);window.addEventListener("online",rede);
    return()=>{parar();clearTimeout(saveTimer.current);document.removeEventListener("visibilitychange",ver);window.removeEventListener("online",rede);};
  },[loaded]);

  const orcamentos={data:orcData,update:(k,v)=>setOrcData(p=>({...p,[k]:v})),aplicar:f=>setOrcData(p=>({...p,...f(p)}))};
  // No celular a faixa de telas rola: mantém a tela aberta à vista
  const faixa=useRef(null);
  useEffect(()=>{const f=faixa.current,b=f&&f.querySelector("[aria-current]");if(b)f.scrollLeft=b.offsetLeft-f.offsetLeft-(f.clientWidth-b.offsetWidth)/2;},[tab,loaded]);
  // Usados pelo app: abrir uma tela daqui e garantir que tudo foi salvo antes de sair da conta
  window._finIr=setTab;
  window._finSalvar=async()=>{
    if(!loaded||syncStatus==="ok")return true;
    clearTimeout(saveTimer.current);
    try{await sincronizar();return true;}
    catch(e){setSyncStatus("erro");return window.confirm("Suas últimas alterações no financeiro não foram salvas na nuvem. Sair mesmo assim?");}
  };
  const sair=()=>window._fbSair();
  const semCatExt=extrato.filter(e=>!e.categoriaId).length;
  const semCatFat=fatura.filter(e=>!e.categoriaId).length;
  const syncLabels={carregando:"Carregando",ok:"Salvo",salvando:"Salvando",erro:"Erro ao salvar"};

  if(erroCarga)return(<TelaCentral>
    <div style={{fontSize:16,fontWeight:700}}>{erroCarga==="permissao"?"Esta conta não tem acesso":"Não foi possível carregar seus dados"}</div>
    <div style={{fontSize:13,color:C.textMid,maxWidth:380}}>{erroCarga==="permissao"?`Você entrou como ${user.email}. Saia e entre com a conta autorizada.`:"Confira sua conexão e tente de novo. Nada foi alterado na nuvem."}</div>
    <div style={{display:"flex",gap:10}}><Btn onClick={()=>location.reload()} variant="soft">Tentar de novo</Btn><Btn onClick={sair} variant="ghost">Sair</Btn></div>
  </TelaCentral>);
  if(!loaded)return(<TelaCentral><div className="muted" style={{fontWeight:600}}>Carregando seus dados…</div></TelaCentral>);

  const invId=catInvest(categorias,invest)?.id;
  const contagem={extrato:semCatExt,cartao:semCatFat};
  const irPara=(m,a)=>{setMesSel(m);setAno(a);};
  return(<>
    <header className="top"><div className="top-in">
      <h1 className="brand">Financeiro</h1>
      <nav ref={faixa} className="nav" aria-label="Telas do financeiro">{TABS.map(t=>(<button key={t.id} aria-current={tab===t.id?"page":undefined} onClick={()=>setTab(t.id)}><Icone n={t.id} t={22}/>{t.curto?<><span className="so-d">{t.label}</span><span className="so-m" aria-hidden="true">{t.curto}</span></>:t.label}{contagem[t.id]>0&&<span className="count" title={`${contagem[t.id]} sem categoria`}>{contagem[t.id]}</span>}</button>))}</nav>
      <div className="top-r">
        <span className={"sync "+syncStatus} role="status">{syncLabels[syncStatus]}</span>
        <button className="icon" aria-label="Cadastro" title="Cadastro" aria-current={tab==="cadastro"?"page":undefined} onClick={()=>setTab("cadastro")}><Icone n="cadastro"/></button>
      </div>
    </div></header>
    <main className="page">
      {tab==="inicio"&&<TabInicio extrato={extrato} fatura={fatura} categorias={categorias} cartoes={cartoes} orc={orcData} mesSel={mesSel} ano={ano} irPara={irPara} saldoTotal={saldoTotal} temReserva={bancos.some(ehReserva)} setTab={setTab} invId={invId}/>}
      {tab==="anual"&&<TabAnual fatura={fatura} invId={invId} extrato={extrato} categorias={categorias} saldoTotal={saldoTotal} calcSaldoBanco={calcSaldoBanco} bancos={bancos} ano={ano} setAno={setAno} anos={anos} abrirMes={m=>{setMesSel(m);setTab("mensal");}}/>}
      {tab==="mensal"&&<TabMensal extrato={extrato} orcamentos={orcamentos} categorias={categorias} mesSel={mesSel} setMesSel={setMesSel} ano={ano} setAno={setAno} anos={anos} planejar={planejar} setPlanejar={setPlanejar} fatura={fatura} invId={invId}/>}
      {tab==="extrato"&&<TabExtrato extrato={extrato} setExtrato={setExtrato} categorias={categorias} bancos={bancos} calcSaldoBanco={calcSaldoBanco} mesSel={mesSel} ano={ano} irPara={irPara} soSemCat={soSemCat} catIni={catIni} fatura={fatura}/>}
      {tab==="invest"&&<TabInvest extrato={extrato} categorias={categorias} config={invest} setConfig={setInvest} ano={ano} setAno={setAno} anos={anos} abrirMes={(m,cat)=>{setMesSel(m);setTab("extrato",{cat});}} setTab={setTab}/>}
      {tab==="cartao"&&<TabCartao extrato={extrato} fatura={fatura} setFatura={setFatura} categorias={categorias} cartoes={cartoes} setCartoes={setCartoes}/>}
      {tab==="cadastro"&&<TabCadastro categorias={categorias} setCategorias={setCategorias} bancos={bancos} setBancos={setBancos} allData={{categorias,bancos,cartoes,extrato,fatura,orcData,invest}} restore={restoreBackup}/>}
    </main>
  </>);
}

ReactDOM.createRoot(window._finRaiz).render(<App user={window._finUser}/>);
