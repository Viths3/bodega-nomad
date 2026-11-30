'use strict';
const words = {
 es: {intro:'Registra las diferencias de inventario y revisa quién autoriza cada ajuste.',contract:'Contrato de la API',session:'Sesión de demostración',company:'Empresa',role:'Rol',operator:'Operario',supervisor:'Supervisor',auditor:'Auditor',open:'Cambiar sesión',inventory:'Existencias',adjust:'Solicitar ajuste',product:'Producto',units:'Unidades contadas',reason:'Motivo',request:'Enviar a revisión',audit:'Historial de ajustes',footer:'Solo datos ficticios. Puedes alternar empresas y roles. La sesión expira tras 30 minutos de inactividad y los datos se eliminan después de un día.',pending:'Pendiente',approved:'Aprobado',approve:'Aprobar ajuste',requestedBy:'Solicitó',approvedBy:'Aprobó',empty:'Aún no hay ajustes.',count:'unidades',success:'Solicitud guardada para revisión.',done:'Ajuste aplicado.',conflict:'Las existencias cambiaron o el nuevo conteo coincide con el actual. Vuelve a revisar el producto.',error:'No se pudo completar. Revisa la sesión e inténtalo de nuevo.'},
 en: {intro:'Record stock discrepancies and see who authorizes each adjustment.',contract:'API contract',session:'Demo session',company:'Company',role:'Role',operator:'Operator',supervisor:'Supervisor',auditor:'Auditor',open:'Switch session',inventory:'Stock on hand',adjust:'Request adjustment',product:'Product',units:'Counted units',reason:'Reason',request:'Submit for review',audit:'Adjustment history',footer:'Fictional data only. Switch companies and roles to explore. Sessions expire after 30 minutes of inactivity and data is deleted after a day.',pending:'Pending',approved:'Approved',approve:'Approve adjustment',requestedBy:'Requested by',approvedBy:'Approved by',empty:'No adjustments yet.',count:'units',success:'Request saved for review.',done:'Adjustment applied.',conflict:'Stock changed or the new count matches the current quantity. Review the product and try again.',error:'Could not complete the action. Check your session and retry.'},
};
Object.assign(words.es, {
  intro:'Del conteo físico al ajuste aprobado, con historial de cada cambio.', session:'Espacio de trabajo',
  demoData:'Datos de ejemplo', open:'Abrir inventario', switch:'Aplicar cambio', adjust:'Registrar conteo físico',
  guideTitle:'Prueba un ajuste de principio a fin', guideCount:'Entra como operario y registra un conteo físico.',
  guideApprove:'Cambia a supervisor y aprueba el ajuste pendiente.', guideAudit:'Consulta quién hizo el cambio en el historial.',
  choose:'Elige la empresa y el rol para empezar.', products:'productos', pendingCount:'por revisar', countAction:'Registrar conteo',
  onHand:'En sistema', counted:'Conteo', difference:'Diferencia', before:'Antes', after:'Propuesto',
  operatorGuide:'Registra un conteo diferente al stock para solicitar un ajuste.',
  supervisorGuide:'Revisa los conteos pendientes y aprueba los ajustes que correspondan.',
  auditorGuide:'Puedes consultar existencias, motivos e historial.',
  reviewAsSupervisor:'Revisar como supervisor',
});
Object.assign(words.en, {
  intro:'From physical counts to approved adjustments, with a record of every change.', session:'Workspace',
  demoData:'Sample data', open:'Open inventory', switch:'Apply change', adjust:'Record physical count',
  guideTitle:'Try an adjustment from start to finish', guideCount:'Open as an operator and record a physical count.',
  guideApprove:'Switch to supervisor and approve the pending adjustment.', guideAudit:'Check who made the change in the history.',
  choose:'Choose a company and role to get started.', products:'products', pendingCount:'awaiting review', countAction:'Record count',
  onHand:'On hand', counted:'Counted', difference:'Difference', before:'Before', after:'Proposed',
  operatorGuide:'Log a count that differs from stock to request an adjustment.',
  supervisorGuide:'Review pending counts and approve the appropriate adjustments.',
  auditorGuide:'You can review stock, reasons and adjustment history.',
  reviewAsSupervisor:'Review as supervisor',
});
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
async function switchContext(data) {
  session = await api('/api/demo/session','POST',data);
  $('session').elements.company.value = session.company;
  $('session').elements.role.value = session.role;
  $('adjustment').reset();
  stock = [];
  changes = [];
  await refresh();
}
function updateDifference() {
  const t = words[lang];
  const fields = $('adjustment').elements;
  const item = stock.find((candidate) => candidate.sku === fields.sku.value);
  const count = fields.units.valueAsNumber;
  const delta = count - (item?.units ?? 0);
  $('difference').textContent = item
    ? t.onHand + ' ' + item.units + (Number.isInteger(count)
      ? ' / ' + t.counted + ' ' + count + ' / ' + t.difference + ' ' + (delta > 0 ? '+' : '') + delta
      : '')
    : '';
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
  $('language').textContent = lang === 'es' ? 'English' : 'Español';
  for (const item of document.querySelectorAll('[data-t]')) item.textContent = t[item.dataset.t];
  $('active').textContent = session
    ? $('session').elements.company.querySelector('[value="' + session.company + '"]').textContent + ' · ' + t[session.role.toLowerCase()]
    : t.choose;
  const company = session?.company ?? $('session').elements.company.value;
  $('company-mark').dataset.company = company;
  $('company-mark').textContent = company === 'ANDES' ? 'A' : 'C';
  $('apply-session').textContent = session ? t.switch : t.open;
  $('start-guide').hidden = Boolean(session);
  $('stock-count').textContent = stock.length + ' ' + t.products;
  const pending = changes.filter((change) => change.status === 'PENDING').length;
  $('pending-count').textContent = pending + ' ' + t.pendingCount;
  $('role-guide').textContent = session ? t[session.role.toLowerCase() + 'Guide'] : '';
  $('supervisor-shortcut').hidden = session?.role !== 'OPERATOR' || pending === 0;
  $('supervisor-shortcut').disabled = busy;
  $('status').textContent = t[message] ?? '';
  $('dashboard').hidden = !session;
  $('adjustment').hidden = session?.role !== 'OPERATOR';
  $('session').querySelector('button').disabled = busy;
  $('adjustment').querySelector('button').disabled = busy;
  const picker = $('adjustment').elements.sku;
  const selected = picker.value;
  picker.replaceChildren(...stock.map(item => new Option(item.name, item.sku)));
  if (stock.some(item => item.sku === selected)) picker.value = selected;
  updateDifference();
  $('stock').replaceChildren(...stock.map(item => {
    const li = element('li','');
    const name = element('div',item.name);
    name.append(element('small',item.sku));
    const actions = element('div','');
    actions.className = 'stock-actions';
    actions.append(element('strong',item.units+' '+t.count));
    if (session?.role === 'OPERATOR') {
      const count = element('button',t.countAction);
      count.type = 'button';
      count.disabled = busy;
      count.addEventListener('click',() => {
        const fields = $('adjustment').elements;
        if (fields.sku.value !== item.sku) fields.units.value = '';
        fields.sku.value = item.sku;
        updateDifference();
        fields.units.focus();
      });
      actions.append(count);
    }
    li.append(name,actions);
    return li;
  }));
  $('changes').replaceChildren(...(changes.length ? changes.map(change => {
    const li = element('li','');
    const description = element('div','');
    const status = element('span',change.status === 'APPROVED' ? t.approved : t.pending);
    status.className = 'badge';
    const quantities = element('p',t.before+' '+change.beforeUnits+' / '+t.after+' '+change.targetUnits);
    quantities.className = 'history-quantity';
    description.append(element('strong',stock.find((item) => item.sku === change.sku)?.name ?? change.sku),
      status, quantities, element('p',change.reason));
    const format = new Intl.DateTimeFormat(lang === 'es' ? 'es-EC' : 'en-US',{dateStyle:'medium',timeStyle:'short'});
    description.append(element('small',t.requestedBy+' '+change.requestedBy+' · '+format.format(new Date(change.requestedAt))));
    if (change.approvedBy) description.append(element('small',t.approvedBy+' '+change.approvedBy+' · '+format.format(new Date(change.approvedAt))));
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
$('session').elements.company.addEventListener('change', () => { if (!session) render(); });
$('session').addEventListener('submit',(event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  run(() => switchContext(data));
});
$('supervisor-shortcut').addEventListener('click',() => {
  if (session?.role === 'OPERATOR') run(() => switchContext({company:session.company, role:'SUPERVISOR'}));
});
$('adjustment').addEventListener('input',updateDifference);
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
