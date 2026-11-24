import React from "react";

export function PageHeading({title, children}) {
  return <header className="page-heading">
    <h1>{title}</h1>
    {children}
  </header>;
}
