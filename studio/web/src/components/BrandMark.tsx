import React from "react";
import icon from "../img/icon.png";

export const BrandMark: React.FC<{ className?: string }> = ({ className = "brand-mark" }) => (
  <img src={icon} className={className} alt="Vas Clipper" draggable={false} />
);
