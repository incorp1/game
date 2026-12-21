export let action='';
export let extra:unknown;
export function reason(name:string,details?:unknown){action=name;extra=details;}
