/** Draft allocation of Group travelers. No Foundry documents or writes.
 * Personal mount ownership supplies a default, never a permanent restriction.
 */
export function suggestedTravelAssignments(travelers,methods,overrides={},resources={}){
  const keys=methods.map(m=>m.key);
  if(!keys.length)return {};
  const fallback=keys.includes("owned|walking")?"owned|walking":keys[0];
  const defaults=Object.fromEntries(travelers.map(t=>[t.id,fallback]));
  const owned=methods.filter(method=>method.key.startsWith("owned|")&&method.key!=="owned|walking");
  const placed=new Set();
  for(const [id,key] of Object.entries(overrides)){
    if(Object.hasOwn(defaults,id)&&keys.includes(key)){
      defaults[id]=key;
      placed.add(id);
    }
  }
  for(const method of owned){
    for(const {assignedTo} of resources[method.key]??[]){
      if(assignedTo&&Object.hasOwn(defaults,assignedTo)&&!placed.has(assignedTo)){
        defaults[assignedTo]=method.key;
        placed.add(assignedTo);
      }
    }
  }
  for(const method of owned){
    let taken=[...placed].filter(id=>defaults[id]===method.key).length;
    const pool=(resources[method.key]??[]).filter(resource=>!resource.assignedTo);
    const available=pool.reduce((total,resource)=>total+(resource.quantity??0),0);
    taken-= (resources[method.key]??[]).filter(resource=>
      resource.assignedTo&&placed.has(resource.assignedTo)&&defaults[resource.assignedTo]===method.key).length;
    for(const rider of pool.flatMap(resource=>resource.preferredRiders??[])){
      if(taken>=available)break;
      if(!Object.hasOwn(defaults,rider)||placed.has(rider))continue;
      defaults[rider]=method.key;
      placed.add(rider);
      taken++;
    }
  }
  return defaults;
}

export function remainingTravelSeats(travelers,methods,assignments){
  return methods.map(method=>{
    const assigned=travelers.filter(t=>assignments[t.id]===method.key);
    const seats=assigned.reduce((n,t)=>n+t.seats,0);
    return {...method,passengers:assigned.length,seatsUsed:seats};
  });
}
