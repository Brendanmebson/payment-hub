/** The product's uploaded icon, or a coloured initial when it has none. */
export function ProductIcon({ tag, name, icon, size = 40 }: { tag: string; name?: string; icon?: string; size?: number }) {
  const style = { width: size, height: size, borderRadius: Math.round(size / 4.5), fontSize: Math.round(size * 0.42) };
  if (icon) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="picon" src={icon} alt="" width={size} height={size} style={style} />;
  }
  let h = 0;
  for (const c of tag) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className="picon initial" aria-hidden style={{ ...style, background: `hsl(${h} 45% 38%)` }}>
      {(name || tag).charAt(0).toUpperCase()}
    </span>
  );
}
