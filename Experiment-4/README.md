# Experiment 4 — Basic GraphQL API (`express` + `express-graphql`)

A GraphQL API server built with `express`, `express-graphql`, and `graphql`, exposing queries, mutations, and the interactive GraphiQL explorer.

## Files

- `schema.js`: GraphQL SDL schema (`Query` & `Mutation`) and isolated in-memory resolvers (`createRootValue`).
- `server.js`: Express server mounting `graphqlHTTP` at `/graphql` with `graphiql: true` and a metadata check at `/`.
- `test.js`: Automated integration tests using `node:test`.

## Usage

```powershell
cd Experiment-4
npm install
npm start
```

Open `http://127.0.0.1:4000/graphql` in a browser for GraphiQL, or send GraphQL queries via HTTP:

```graphql
query {
  hello(name: "Node.js")
  status { ok service timestamp }
  items { id title completed }
}

mutation {
  createItem(title: "Build GraphQL API") {
    id
    title
    completed
  }
}
```

Run tests:

```powershell
npm test
```
