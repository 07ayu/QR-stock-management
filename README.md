# Stock Management System

An end-to-end inventory tracking and store management application built with NestJS, TypeORM, PostgreSQL, and React.

## 📁 Repository Structure

- [`server/`](./server): NestJS backend application with TypeORM entities, authentication, and REST APIs.
- [`client/`](./client): Frontend Progressive Web App (React 19 + TypeScript + Tailwind CSS v4).
- [`docs/database/`](./docs/database): Database visual representations, Entity-Relationship Diagrams (ERD), interactive HTML schema visualizer, DBML, and PostgreSQL DDL scripts.
- [`docs/NEXT_PHASES.md`](./docs/NEXT_PHASES.md): Comprehensive project roadmap and next implementation phases (database expansion, REST modules, POS transactions, WhatsApp delivery).

## 🗄️ Database Visual Representations & Documentation

Visual representations of the database schema are available in [`docs/database/`](./docs/database):

- **[Interactive ERD Viewer](./docs/database/interactive-erd.html)**: Interactive visual tool with pan, zoom, search filtering, and state machine diagrams (open directly in browser).
- **[Vector ERD Diagram](./docs/database/erd.svg)**: High-resolution SVG diagram.
- **[Schema Documentation & Data Dictionary](./docs/database/README.md)**: Full table definitions, constraints, enums, and foreign key relations.
- **[DBML Definition](./docs/database/schema.dbml)**: For import into [dbdiagram.io](https://dbdiagram.io).
- **[PostgreSQL DDL](./docs/database/schema.sql)**: Raw SQL schema definition.

