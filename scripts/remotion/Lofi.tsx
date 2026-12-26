// Creator Video Kit Starter: camera footage stays natural in this set. The Stage asks for this file, so it is here and
// passes the picture through unchanged.
import React from 'react';
export type LofiOptions = {strength?: number; leak?: number; stamp?: string | false};
export const Lofi: React.FC<LofiOptions & {children: React.ReactNode}> = ({children}) => <>{children}</>;
