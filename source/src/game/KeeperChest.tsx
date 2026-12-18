import { itemName, Q_NAMES, Q_COLORS, type Item } from './model';
import './expedition.css';

export function Rune({ index }: {index:number}) {
  return <span aria-hidden="true" className="rune-art" style={{backgroundPosition:`${index%8*100/7}% ${Math.floor(index/8)*100/7}%`}} />;
}
export function KeeperChest({items, choose}:{items:Item[]; choose:(id:string)=>void}) {
  return <section className="keeper-chest" aria-label="Награда смотрителя">
    <h3 className="font-display">Сундук смотрителя</h3>
    <p>Выбери один предмет</p>
    <div>{items.map(item=><button key={item.id} style={{borderColor:Q_COLORS[item.q]}} onClick={()=>choose(item.id)}>
      <img src={`./assets/item/${item.base}.webp`} width="38" height="38" alt="" />
      <b>{itemName(item)}</b><small style={{color:Q_COLORS[item.q]}}>{Q_NAMES[item.q]}</small>
    </button>)}</div>
  </section>;
}
