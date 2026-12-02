export const isEngineer=member=>member?.app_role==='employee'&&['muhandis','инженер'].includes(member.position?.trim().toLowerCase());
export function staffRole(member){
 if(member.app_role==='admin')return 'admin';
 if(member.app_role==='director')return 'director';
 const position=member.position?.trim().toLowerCase();
 if(['hisobchi','бухгалтер'].includes(position))return 'accountant';
 if(['omborchi','кладовщик'].includes(position))return 'warehouse';
 if(['prorab','прораб'].includes(position))return 'foreman';
 if(['brigadir','brigadar','brigada boshlig‘i',"brigada boshlig'i",'бригадир'].includes(position))return 'brigadier';
 return 'employee';
}
