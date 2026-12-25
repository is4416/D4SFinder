// ---------- ---------- ---------- ---------- ----------
// import
// ---------- ---------- ---------- ---------- ----------

import { app } from "hyperapp"

import h from "hyperapp-jsx-pragma"

import type { RootDirectory, State } from "./component"
import { effect_initialize, ToolBar, Finder, SearchResult } from "./component"

// ---------- ---------- ---------- ---------- ----------
// action_changeSearchType
// ---------- ---------- ---------- ---------- ----------

const action_changeSearchType = (state: State, typeName: string) => {
	return {
		...state,
		searchType: typeName
	}
}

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
		searchType     : "fileName",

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
					<label>
						<input
							type     = "radio"
							name     = "search"
							value    = "path"
							checked  = { state.searchType === "path" }
							onchange = { [action_changeSearchType, "path"] }
						/>
						<span>path</span>
					</label>
					<label>
						<input
							type     = "radio"
							name     = "search"
							value    = "fileName"
							checked  = { state.searchType === "fileName" }
							onchange = { [action_changeSearchType, "fileName"] }
						/>
						<span>file name</span>
					</label>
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