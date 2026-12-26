import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import "dotenv/config";
import { connectDatabase } from "./config/database.js";
import Task from "./models/task.model.js";

// Create MCP Server
const server = new McpServer({
  name: "task-mcp-server",
  version: "1.0.0",
});

// Register list_tasks tool
server.registerTool(
  "list_tasks",
  {
    title: "List Tasks",
    description: "Retrieve all tasks from the task management application.",
    inputSchema: {},
  },
  async () => {
    try {
      const tasks = await Task.find().sort({ createdAt: -1 });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(tasks, null, 2),
          },
        ],
      };
    } catch (error) {
      console.error("Failed to retrieve tasks:", error);

      return {
        content: [
          {
            type: "text",
            text: "Failed to retrieve tasks from the database.",
          },
        ],
        isError: true,
      };
    }
  }
);


// Register tasks resource
server.registerResource(
  "all-tasks",
  "tasks://all",
  {
    title: "All Tasks",
    description: "Provides all tasks stored in the task management application.",
    mimeType: "application/json",
  },
  async (uri) => {
    try {
      const tasks = await Task.find().sort({ createdAt: -1 });

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(tasks, null, 2),
          },
        ],
      };
    } catch (error) {
      console.error("Failed to read tasks resource:", error);
      throw error;
    }
  }
);


server.registerPrompt(
  "analyze_task_progress",
  {
    title: "Analyze Task Progress",
    description:
      "Analyze task completion, pending work, and priorities.",
  },
  async () => {
    return {
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `
You are an AI task management assistant.

Analyze the user's task information and provide:

1. Total number of tasks.
2. Number of completed tasks.
3. Number of pending tasks.
4. Number of tasks in progress.
5. Identify high-priority pending tasks.
6. Recommend which tasks should be completed first.

Explain the analysis clearly and provide practical recommendations.

Use the task data provided by the user as your source of information.
            `.trim(),
          },
        },
      ],
    };
  }
);


server.registerTool(
  "create_task",
  {
    title: "Create Task",
    description: "Create a new task in the task management application.",
    inputSchema: {
      title: z.string().min(1),
      description: z.string().optional(),
      priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
      dueDate: z.string().optional(),
    },
  },
  async ({ title, description, priority, dueDate }) => {
    try {
      const task = await Task.create({
        title,
        description,
        priority,
        dueDate: dueDate ? new Date(dueDate) : undefined,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(task, null, 2),
          },
        ],
      };
    } catch (error) {
      console.error("Failed to create task:", error);

      return {
        content: [
          {
            type: "text",
            text: "Failed to create task.",
          },
        ],
        isError: true,
      };
    }
  }
);


server.registerTool(
  "update_task",
  {
    title: "Update Task",
    description: "Update an existing task using its MongoDB ID.",
    inputSchema: {
      taskId: z.string().min(1),
      title: z.string().optional(),
      description: z.string().optional(),
      priority: z.enum(["LOW", "MEDIUM", "HIGH"]).optional(),
      status: z.enum(["PENDING", "IN_PROGRESS", "COMPLETED"]).optional(),
      dueDate: z.string().optional(),
    },
  },
  async ({ taskId, title, description, priority, status, dueDate }) => {
    try {
      const updateData: Record<string, unknown> = {};

      if (title !== undefined) updateData.title = title;
      if (description !== undefined) updateData.description = description;
      if (priority !== undefined) updateData.priority = priority;
      if (status !== undefined) updateData.status = status;
      if (dueDate !== undefined) updateData.dueDate = new Date(dueDate);

      if (Object.keys(updateData).length === 0) {
        return {
            content: [
            {
                type: "text",
                text: "Please provide at least one field to update.",
            },
            ],
            isError: true,
        };
      }

      const task = await Task.findByIdAndUpdate(
        taskId,
        { $set: updateData },
        { returnDocument: "after", runValidators: true }
      );


      if (!task) {
        return {
          content: [
            {
              type: "text",
              text: "Task not found.",
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(task, null, 2),
          },
        ],
      };
    } catch (error) {
      console.error("Failed to update task:", error);

      return {
        content: [
          {
            type: "text",
            text: "Failed to update task.",
          },
        ],
        isError: true,
      };
    }
  }
);



server.registerTool(
  "delete_task",
  {
    title: "Delete Task",
    description: "Delete an existing task using its MongoDB ID.",
    inputSchema: {
      taskId: z.string().min(1),
    },
  },
  async ({ taskId }) => {
    try {
      const task = await Task.findByIdAndDelete(taskId);

      if (!task) {
        return {
          content: [
            {
              type: "text",
              text: "Task not found.",
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text",
            text: `Task "${task.title}" deleted successfully.`,
          },
        ],
      };
    } catch (error) {
      console.error("Failed to delete task:", error);

      return {
        content: [
          {
            type: "text",
            text: "Failed to delete task.",
          },
        ],
        isError: true,
      };
    }
  }
);



// Create MCP Transport
const transport = new StdioServerTransport();

await connectDatabase();

// Connect MCP Server with Transport
await server.connect(transport);