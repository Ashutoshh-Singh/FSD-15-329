'use strict';

const { buildSchema } = require('graphql');

const schema = buildSchema(`
  type Item {
    id: ID!
    title: String!
    completed: Boolean!
  }

  type ServerStatus {
    ok: Boolean!
    service: String!
    timestamp: String!
  }

  type Query {
    hello(name: String): String!
    status: ServerStatus!
    items: [Item!]!
    item(id: ID!): Item
  }

  type Mutation {
    createItem(title: String!, completed: Boolean = false): Item!
    toggleItem(id: ID!): Item
    deleteItem(id: ID!): Boolean!
  }
`);

/**
 * Creates an isolated set of root resolvers and initial seed data per server instance.
 */
function createRootValue() {
  let nextId = 3;
  const store = [
    { id: '1', title: 'Learn GraphQL schema & queries', completed: true },
    { id: '2', title: 'Test mutations in GraphiQL', completed: false },
  ];

  return {
    hello: ({ name }) => {
      const target = typeof name === 'string' && name.trim() ? name.trim() : 'World';
      return `Hello, ${target}!`;
    },

    status: () => ({
      ok: true,
      service: 'Experiment-4 GraphQL API',
      timestamp: new Date().toISOString(),
    }),

    items: () => [...store],

    item: ({ id }) => store.find((entry) => entry.id === String(id)) || null,

    createItem: ({ title, completed = false }) => {
      const cleanTitle = typeof title === 'string' ? title.trim() : '';
      if (!cleanTitle) {
        throw new Error('Item title must be a non-empty string');
      }
      const created = {
        id: String(nextId),
        title: cleanTitle,
        completed: Boolean(completed),
      };
      nextId += 1;
      store.push(created);
      return created;
    },

    toggleItem: ({ id }) => {
      const target = store.find((entry) => entry.id === String(id));
      if (!target) return null;
      target.completed = !target.completed;
      return target;
    },

    deleteItem: ({ id }) => {
      const idx = store.findIndex((entry) => entry.id === String(id));
      if (idx === -1) return false;
      store.splice(idx, 1);
      return true;
    },
  };
}

module.exports = {
  schema,
  createRootValue,
};
