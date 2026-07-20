// ---------- ---------- ---------- ---------- ----------
// import
// ---------- ---------- ---------- ---------- ----------

import { app } from "hyperapp"

import h from "hyperapp-jsx-pragma"

import type { RootDirectory, State } from "./component"
import { effect_initialize, ToolBar, Finder, SearchResult } from "./component"

// ---------- ---------- ---------- ---------- ----------
// entry point
// ---------- ---------- ---------- ---------- ----------

addEventListener("load", () => {

	// State
	const param: State = {
		separator      : "",
		rootDirectories: [] as RootDirectory[],

		searchText     : "",
		histories      : [] as string[],

		filter: {
			file     : true,
			directory: true,
			hide     : false,
			system   : false
		},

		message        : "initialize..."
	}

	// app
	app({
		node: document.body,
		init: [param, effect_initialize],
		view: (state: State) => (<body class = "overflowHidden flexColumn space">
			<header>
				<ToolBar state = { state } idFinder = "finder" />
			</header>

			<main class = "flexGrow overflowHidden">
				<section class = "overflowHidden flexColumn">
					<SearchResult
						state    = { state }
						id       = "searchResult"
						idFinder = "finder"
					/>
				</section>

				<section class = "overflowHidden flexColumn">
					<Finder
						state          = { state }
						id             = "finder"
						idSearchResult = "searchResult"
					/>
				</section>
			</main>

			<footer>{ state.message }</footer>
		</body>)
	})
})