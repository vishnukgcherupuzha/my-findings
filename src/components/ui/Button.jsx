/* Button: shadcn-style variants in the site's tokens.
   variant: primary (lime) | solid (dark) | outline | ghost | destructive. size: md (40px) | sm (34px). */
import { forwardRef } from "react";

export const buttonClass = ({ variant = "outline", size = "md", className = "" } = {}) =>
  `ui-btn ui-btn-${variant} ui-btn-${size} ${className}`.trim();

export const Button = forwardRef(function Button({ variant, size, className, type = "button", ...props }, ref) {
  return <button ref={ref} type={type} className={buttonClass({ variant, size, className })} {...props} />;
});
