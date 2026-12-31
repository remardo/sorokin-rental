export const statuses={booked:'Бронь',issued:'Выдано',returned:'Возвращено',cancelled:'Отменено'};
export const empty=()=>({version:1,equipment:[],bookings:[]});
const fail=m=>{throw Error(m)};
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=100000000;
const time=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))return false;const d=new Date(v+'Z'),parts=[d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes()],given=v.split(/[-T:]/).map(Number);return parts[0]>=2000&&parts[0]<=2100&&parts.every((n,i)=>n===given[i])};
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
export const cents=s=>{if(!/^\d+(?:[.,]\d{1,2})?$/.test(String(s)))fail('Укажите сумму с точностью до копейки.');const n=Math.round(Number(String(s).replace(',','.'))*100);if(!money(n))fail('Сумма вне допустимого диапазона.');return n};
const stamp=s=>{const [y,m,d,h,n]=s.split(/[-T:]/).map(Number);return Date.UTC(y,m-1,d,h,n)};
export const days=(start,end)=>Math.max(1,Math.ceil((stamp(end)-stamp(start))/86400000));
export const charge=b=>b.status==='cancelled'?0:days(b.start,b.status==='returned'?b.actualReturn:b.end)*b.rate;
export const overlap=(a,b)=>a.start<b.end&&b.start<a.end;
export function validate(data){
 if(!data||data.version!==1||!Array.isArray(data.equipment)||!Array.isArray(data.bookings)||data.equipment.length>10000||data.bookings.length>2000)fail('Неверный формат копии реестра.');
 const eids=new Set(),nums=new Set(),bids=new Set();
 for(const e of data.equipment){if(!text(e.id)||eids.has(e.id)||!text(e.name)||!text(e.inventory)||nums.has(e.inventory.trim().toLowerCase())||!money(e.rate))fail('Проверьте экземпляры, номера и ставки.');eids.add(e.id);nums.add(e.inventory.trim().toLowerCase())}
 for(const b of data.bookings){if(!text(b.id)||bids.has(b.id)||!eids.has(b.equipmentId)||!text(b.customer)||!Object.hasOwn(statuses,b.status)||!time(b.start)||!time(b.end)||b.start>=b.end||!money(b.rate)||!money(b.paid)||!money(b.depositReceived)||!money(b.depositReturned)||!money(b.depositRetained)||b.depositReturned+b.depositRetained>b.depositReceived)fail('Проверьте даты, ссылки, суммы и залог бронирования.');bids.add(b.id);if(b.status==='returned'){if(!time(b.actualReturn)||b.actualReturn<=b.start)fail('Фактический возврат должен быть позже начала.')}else if(b.actualReturn!==null)fail('Фактический возврат допустим только для возвращённой аренды.');if(!Number.isSafeInteger(charge(b)))fail('Слишком большая стоимость.');}
 const active=data.bookings.filter(b=>['booked','issued'].includes(b.status));
 for(let i=0;i<active.length;i++)for(let j=i+1;j<active.length;j++){const a=active[i],b=active[j];if(a.equipmentId!==b.equipmentId)continue;if(overlap(a,b))fail('Интервалы бронирований одного экземпляра пересекаются.');if(a.status==='issued'&&b.status==='issued')fail('Экземпляр уже выдан и ещё не возвращён.');}
 return structuredClone(data);
}
export function saveEquipment(data,item){const next=structuredClone(data);const i=next.equipment.findIndex(e=>e.id===item.id);if(i<0)next.equipment.push(item);else next.equipment[i]=item;return validate(next)}
export function saveBooking(data,item){const old=data.bookings.find(b=>b.id===item.id);if(old&&(old.rate!==item.rate||old.equipmentId!==item.equipmentId))fail('Ставка и экземпляр уже зафиксированы. Для другого экземпляра оформите новую аренду.');if(item.status==='issued'&&old?.status!=='issued'&&data.bookings.some(b=>b.id!==item.id&&b.equipmentId===item.equipmentId&&b.status==='issued'))fail('Сначала оформите фактический возврат предыдущей выдачи.');const next=structuredClone(data);const i=next.bookings.findIndex(b=>b.id===item.id);if(i<0)next.bookings.push(item);else next.bookings[i]=item;return validate(next)}
export function removeEquipment(data,id){if(data.bookings.some(b=>b.equipmentId===id))fail('У экземпляра есть история. Сначала сохраните копию и удалите связанные бронирования.');return validate({...data,equipment:data.equipment.filter(e=>e.id!==id)})}
export const importJSON=s=>validate(JSON.parse(s));
export function available(data,id,start,end){return time(start)&&time(end)&&start<end&&!data.bookings.some(b=>b.equipmentId===id&&(b.status==='issued'||b.status==='booked'&&overlap({start,end},b)))}
export function csv(data){const q=s=>'"'+String(s??'').replaceAll('"','""').replace(/^(\s*[=+@-])/,"'$1")+'"';return '\ufeff'+[['Клиент','Инвентарный номер','Начало','Плановый возврат','Фактический возврат','Статус','Ставка ₽','Аренда ₽','Оплачено ₽','Долг ₽','Залог получен ₽','Залог возвращён ₽','Удержано ₽'],...data.bookings.map(b=>[b.customer,data.equipment.find(e=>e.id===b.equipmentId).inventory,b.start,b.end,b.actualReturn,statuses[b.status],b.rate/100,charge(b)/100,b.paid/100,Math.max(0,charge(b)-b.paid)/100,b.depositReceived/100,b.depositReturned/100,b.depositRetained/100])].map(r=>r.map(q).join(';')).join('\r\n')}
