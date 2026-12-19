import { Select as S } from "radix-ui";
import { Check, Chevron } from "./icons.jsx";

/* Select: options = [{ value, label, style? }] */
export function Select({ value, onChange, options, placeholder, label, className = "" }) {
  return (
    <S.Root value={value} onValueChange={onChange}>
      <S.Trigger className={`ui-select ${className}`} aria-label={label}>
        <S.Value placeholder={placeholder} />
        <S.Icon asChild><Chevron /></S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content className="ui-pop ui-select-pop" position="popper" sideOffset={6} align="start">
          <S.Viewport className="ui-select-vp">
            {options.map((o) => (
              <S.Item key={o.value} value={o.value} className="ui-item">
                <S.ItemText><span style={o.style}>{o.label}</span></S.ItemText>
                <S.ItemIndicator className="ui-item-check"><Check /></S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}
