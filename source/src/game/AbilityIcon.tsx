import './ability-art.css';

export function AbilityIcon({ icon }: { icon: number }) {
  return <span aria-hidden="true" className="ability-icon"><span className="ability-sprite" style={{ backgroundPosition: `${(icon % 4) * 100 / 3}% ${Math.floor(icon / 4) * 100 / 3}%` }} /></span>;
}
