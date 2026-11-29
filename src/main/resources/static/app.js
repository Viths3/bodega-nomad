'use strict';
const words = {
 es: {intro:'Registra las diferencias de inventario y revisa quiÃ©n autoriza cada ajuste.',contract:'Contrato de la API',session:'SesiÃ³n de demostraciÃ³n',company:'Empresa',role:'Rol',operator:'Operario',supervisor:'Supervisor',auditor:'Auditor',open:'Cambiar sesiÃ³n',inventory:'Existencias',adjust:'Solicitar ajuste',product:'Producto',units:'Unidades contadas',reason:'Motivo',request:'Enviar a revisiÃ³n',audit:'Historial de ajustes',footer:'Solo datos ficticios. Puedes alternar empresas y roles. La sesiÃ³n expira tras 30 minutos de inactividad y los datos se eliminan despuÃ©s de un dÃ­a.',pending:'Pendiente',approved:'Aprobado',approve:'Aprobar ajuste',requestedBy:'SolicitÃ³',approvedBy:'AprobÃ³',empty:'AÃºn no hay ajustes.',count:'unidades',success:'Solicitud guardada para revisiÃ³n.',done:'Ajuste aplicado.',conflict:'Las existencias cambiaron o el nuevo conteo coincide con el actual. Vuelve a revisar el producto.',error:'No se pudo completar. Revisa la sesiÃ³n e intÃ©ntalo de nuevo.'},
 en: {intro:'Record stock discrepancies and see who authorizes each adjustment.',contract:'API contract',session:'Demo session',company:'Company',role:'Role',operator:'Operator',supervisor:'Supervisor',auditor:'Auditor',open:'Switch session',inventory:'Stock on hand',adjust:'Request adjustment',product:'Product',units:'Counted units',reason:'Reason',request:'Submit for review',audit:'Adjustment history',footer:'Fictional data only. Switch companies and roles to explore. Sessions expire after 30 minutes of inactivity and data is deleted after a day.',pending:'Pending',approved:'Approved',approve:'Approve adjustment',requestedBy:'Requested by',approvedBy:'Approved by',empty:'No adjustments yet.',count:'units',success:'Request saved for review.',done:'Adjustment applied.',conflict:'Stock changed or the new count matches the current quantity. Review the product and try again.',error:'Could not complete the action. Check your session and retry.'},
};
const $ = (id) => document.getElementById(id);
let lang = 'es';
try { if (localStorage.getItem('viths-language') === 'en') lang = 'en'; } catch {}
let session, stock = [], changes = [], message = '';
let busy = false;
const element = (tag, text) => Object.assign(document.createElement(tag), {textContent:text});
async function api(path, method='GET', body) {
  const headers = {};
  if (method !== 'GET') {
    const response = await fetch('/api/csrf');
    if (!response.ok) throw new Error('error');
    const {header,token} = await response.json();
    headers[header] = token;
    if (body) headers['Content-Type'] = 'application/json';
  }
  const response = await fetch(path, {method,headers,body:body ? JSON.stringify(body) : undefined});
  if (!response.ok) throw new Error(response.status === 409 ? 'conflict' : 'error');
  return response.json();
}
async function refresh() {
  [stock,changes] = await Promise.all([api('/api/inventory'),api('/api/adjustments')]);
}
async function run(action) {
  if (busy) return;
  busy = true;
  message = '';
  render();
  try { await action(); }
  catch (error) { message = error.message === 'conflict' ? 'conflict' : 'error'; }
  finally { busy = false; render(); }
}
function render() {
  const t = words[lang];
  document.documentElement.lang = lang;
  $('language').textContent = lang === 'es' ? 'English' : 'EspaÃ±ol';
  for (const item of document.querySelectorAll('[data-t]')) item.textContent = t[item.dataset.t];
  $('active').textContent = session ? session.company + ' Â· ' + t[session.role.toLowerCase()] : '';
  $('status').textContent = t[message] ?? '';
  $('dashboard').hidden = !session;
  $('adjustment').hidden = session?.role !== 'OPERATOR';
  $('session').querySelector('button').disabled = busy;
  $('adjustment').querySelector('button').disabled = busy;
  const picker = $('adjustment').elements.sku;
  const selected = picker.value;
  picker.replaceChildren(...stock.map(item => new Option(item.name, item.sku)));
  if (stock.some(item => item.sku === selected)) picker.value = selected;
  $('stock').replaceChildren(...stock.map(item => {
    const li = element('li','');
    const name = element('div',item.name);
    name.append(element('small',item.sku));
    li.append(name,element('strong',item.units+' '+t.count));
    return li;
  }));
  $('changes').replaceChildren(...(changes.length ? changes.map(change => {
    const li = element('li','');
    const description = element('div','');
    const status = element('span',change.status === 'APPROVED' ? t.approved : t.pending);
    status.className = 'badge';
    description.append(status, element('p',change.sku+' Â· '+change.beforeUnits+' â†’ '+change.targetUnits), element('p',change.reason));
    const format = new Intl.DateTimeFormat(lang === 'es' ? 'es-EC' : 'en-US',{dateStyle:'medium',timeStyle:'short'});
    description.append(element('small',t.requestedBy+' '+change.requestedBy+' Â· '+format.format(new Date(change.requestedAt))));
    if (change.approvedBy) description.append(element('small',t.approvedBy+' '+change.approvedBy+' Â· '+format.format(new Date(change.approvedAt))));
    li.append(description);
    if (session.role === 'SUPERVISOR' && change.status === 'PENDING') {
      const button = element('button',t.approve);
      button.type = 'button';
      button.disabled = busy;
      button.addEventListener('click',() => run(async () => {
        await api('/api/adjustments/'+change.id+'/approve','POST');
        await refresh();
        message = 'done';
      }));
      li.append(button);
    }
    return li;
  }) : [element('li',t.empty)]));
}
$('session').addEventListener('submit',(event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  run(async () => {
    session = await api('/api/demo/session','POST',data);
    stock = [];
    changes = [];
    await refresh();
  });
});
$('adjustment').addEventListener('submit',(event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = Object.fromEntries(new FormData(form));
  run(async () => {
    await api('/api/adjustments','POST',{...data,units:Number(data.units)});
    form.reset();
    await refresh();
    message = 'success';
  });
});
$('language').addEventListener('click',() => {
  lang = lang === 'es' ? 'en' : 'es';
  try { localStorage.setItem('viths-language',lang); } catch {}
  render();
});
render();
