"use client";
import { useStore } from "@nanostores/react";
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import type React from "react";
import { useEffect } from "react";
import { $theme } from "@/stores/theme";

// @lat: [[ui-components#Shared widgets]]
function ThemeSync() {
	const theme = useStore($theme);
	const { setTheme } = useTheme();

	useEffect(() => {
		setTheme(theme);
	}, [theme, setTheme]);

	return null;
}

// @lat: [[ui-components#Shared widgets]]
export default function ThemeProvider({ children }: { children: React.ReactNode }) {
	return (
		<NextThemesProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			disableTransitionOnChange
		>
			<ThemeSync />
			{children}
		</NextThemesProvider>
	);
}
