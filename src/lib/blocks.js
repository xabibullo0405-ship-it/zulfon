import {staffRole} from './staffRoles.js';
// Block labels of an object: the same names the usage, request and drawing forms use.
export const projectBlocks=project=>Array.from({length:Math.min(Number(project?.block_count)||0,26)},(_,i)=>`${String.fromCharCode(65+i)} blok`);
// Assignments count only for the object the brigadier works on now.
export const blocksOf=(rows,id,projectId)=>(rows||[]).filter(r=>r.brigadier_id===id&&r.project_id===projectId).map(r=>r.block_label).sort();
// Active brigadiers who cannot work yet. people: {id,position|role,projectId|project_id}.
export function withoutBlocks(people,rows){
 return (people||[]).filter(p=>staffRole({app_role:'employee',position:p.position??p.role})==='brigadier'&&!blocksOf(rows,p.id,p.project_id??p.projectId).length);
}
