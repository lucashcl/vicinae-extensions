import { Action, ActionPanel, Icon, List, LocalStorage } from "@vicinae/api";
import { useEffect, useMemo, useState } from "react";
import {
	type Category,
	type CategoryId,
	categories,
	type Kaomoji,
	kaomojis,
} from "./kaomojis";

const FAVORITES_KEY = "kaomoji-favorites";
const ALL = "all";

const categoryById = new Map<CategoryId, Category>(
	categories.map((c) => [c.id, c]),
);

async function loadFavorites(): Promise<Set<string>> {
	const raw = await LocalStorage.getItem<string>(FAVORITES_KEY);
	if (!raw) return new Set();
	try {
		return new Set(JSON.parse(raw));
	} catch {
		return new Set();
	}
}

async function saveFavorites(favs: Set<string>) {
	await LocalStorage.setItem(FAVORITES_KEY, JSON.stringify([...favs]));
}

/** Lowercased text a kaomoji can be found by: itself, its aliases and its category. */
function searchableText(k: Kaomoji): string {
	const category = categoryById.get(k.category);
	return [
		k.value,
		...k.aliases,
		k.category,
		category?.title ?? "",
		...(category?.keywords ?? []),
	]
		.join(" ")
		.toLowerCase();
}

const searchIndex = new Map<Kaomoji, string>(
	kaomojis.map((k) => [k, searchableText(k)]),
);

/** Every whitespace-separated term of the query must appear somewhere. */
function matches(k: Kaomoji, query: string): boolean {
	const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
	const haystack = searchIndex.get(k) ?? "";
	return terms.every((t) => haystack.includes(t));
}

function KaomojiItem({
	kaomoji,
	isFavorite,
	showCategory,
	onToggleFavorite,
}: {
	kaomoji: Kaomoji;
	isFavorite: boolean;
	showCategory: boolean;
	onToggleFavorite: (value: string) => void;
}) {
	const category = categoryById.get(kaomoji.category);
	return (
		<List.Item
			title={kaomoji.value}
			subtitle={kaomoji.aliases.join(", ")}
			icon={isFavorite ? Icon.Star : Icon.Emoji}
			accessories={
				showCategory && category ? [{ tag: category.title }] : undefined
			}
			actions={
				<ActionPanel>
					<Action.Paste title="Paste Kaomoji" content={kaomoji.value} />
					<Action.CopyToClipboard
						title="Copy Kaomoji"
						content={kaomoji.value}
						shortcut={{ modifiers: ["ctrl"], key: "c" }}
					/>
					<Action
						title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
						icon={isFavorite ? Icon.StarDisabled : Icon.Star}
						shortcut={{ modifiers: ["ctrl"], key: "f" }}
						onAction={() => onToggleFavorite(kaomoji.value)}
					/>
				</ActionPanel>
			}
		/>
	);
}

export default function KaomojiList() {
	const [searchText, setSearchText] = useState("");
	const [category, setCategory] = useState<string>(ALL);
	const [favorites, setFavorites] = useState<Set<string>>(new Set());
	const [loaded, setLoaded] = useState(false);

	useEffect(() => {
		loadFavorites().then((favs) => {
			setFavorites(favs);
			setLoaded(true);
		});
	}, []);

	const toggleFavorite = (value: string) => {
		setFavorites((prev) => {
			const next = new Set(prev);
			if (next.has(value)) {
				next.delete(value);
			} else {
				next.add(value);
			}
			saveFavorites(next);
			return next;
		});
	};

	const filtered = useMemo(
		() =>
			kaomojis.filter(
				(k) =>
					(category === ALL || k.category === category) &&
					(!searchText || matches(k, searchText)),
			),
		[category, searchText],
	);

	const favoriteItems = filtered.filter((k) => favorites.has(k.value));
	const sections = categories
		.map((c) => ({
			category: c,
			items: filtered.filter(
				(k) => k.category === c.id && !favorites.has(k.value),
			),
		}))
		.filter((s) => s.items.length > 0);

	return (
		<List
			searchBarPlaceholder="Search kaomojis by alias or category..."
			onSearchTextChange={setSearchText}
			searchText={searchText}
			isLoading={!loaded}
			searchBarAccessory={
				<List.Dropdown
					tooltip="Category"
					value={category}
					onChange={setCategory}
					storeValue
				>
					<List.Dropdown.Item title="All Categories" value={ALL} />
					<List.Dropdown.Section title="Categories">
						{categories.map((c) => (
							<List.Dropdown.Item
								key={c.id}
								title={c.title}
								value={c.id}
								keywords={c.keywords}
							/>
						))}
					</List.Dropdown.Section>
				</List.Dropdown>
			}
		>
			{favoriteItems.length > 0 && (
				<List.Section title={`★ Favorites (${favoriteItems.length})`}>
					{favoriteItems.map((k) => (
						<KaomojiItem
							key={k.value}
							kaomoji={k}
							isFavorite
							showCategory
							onToggleFavorite={toggleFavorite}
						/>
					))}
				</List.Section>
			)}
			{sections.map(({ category: c, items }) => (
				<List.Section key={c.id} title={`${c.title} (${items.length})`}>
					{items.map((k) => (
						<KaomojiItem
							key={k.value}
							kaomoji={k}
							isFavorite={false}
							showCategory={false}
							onToggleFavorite={toggleFavorite}
						/>
					))}
				</List.Section>
			))}
		</List>
	);
}
