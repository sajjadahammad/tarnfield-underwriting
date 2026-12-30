"use client";
import { Printer } from "lucide-react";
import { Button } from "./ui/button";
export const PrintButton = () => <Button size="sm" className="no-print" onClick={() => window.print()}><Printer className="size-3.5" />Print or save as PDF</Button>;
