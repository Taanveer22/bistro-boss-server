// ===== STEP 1: Import the tools we need =====
import express from "express";
import cors from "cors";
import { MongoClient, ObjectId } from "mongodb";
import dotenv from "dotenv";
import jwt from "jsonwebtoken";
import Stripe from "stripe";

// ===== STEP 2: Read the .env file =====
dotenv.config();

// ===== STEP 3: Create the server =====
const app = express();
const port = process.env.PORT || 5000;
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// ===== STEP 4: Middlewares =====
app.use(express.json());
app.use(cors());

const verifyToken = (req, res, next) => {
  console.log("inside verify token", req.headers);
  if (!req.headers.authorization) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  const token = req.headers.authorization.split(" ")[1];
  console.log("inside verify token", token);

  jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, (error, decoded) => {
    if (error) {
      return res.status(401).send({ message: "unauthorized access" });
    }
    req.decoded = decoded;
    next();
  });
};

const verifyAdmin = async (req, res, next) => {
  const query = { email: req.decoded.email };
  const user = await usersCollection.findOne(query);
  const isAdmin = user?.role === "admin";
  if (!isAdmin) {
    return res.status(403).send({ message: "forbidden access" });
  }
  next();
};

// ===== STEP 5: Set up the database connection =====
const client = new MongoClient(
  `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.89rnkti.mongodb.net/`,
);

// global declaretion of database and collections
const database = client.db("bistroBossDB");
let usersCollection = database.collection("users");
let menusCollection = database.collection("menus");
let reviewsCollection = database.collection("reviews");
let cartsCollection = database.collection("carts");
let paymentsCollection = database.collection("payments");

// ===== STEP 6: Function to CONNECT to the database =====
async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("MongoDB connected successfully!");
  } catch (error) {
    console.log("MongoDB connection error:", error);
    throw error; // pass the error along so the server won't start
  }
}

// ===== STEP 7: Function to DISCONNECT from the database =====
async function disconnectFromMongoDB() {
  console.log("Closing MongoDB connection...");
  await client.close();
}

// ===== STEP 8: Routes (the URLs our server answers) =====
app.get("/", (req, res) => {
  res.send("Bistro boss server is running!");
});

// ***JWT SESSION
app.post("/jwt/login", async (req, res) => {
  const payloadUser = req.body;
  const token = jwt.sign(payloadUser, process.env.ACCESS_TOKEN_SECRET, {
    expiresIn: "1d",
  });
  res.send({ token });
});

// ***NORMAL USERS COLLECTION
app.get("/users", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const result = await usersCollection.find().toArray();
    res.send(result);
  } catch (error) {
    console.log("Error getting users data :", error);
    res.status(500).send({ message: "users data get problem" });
  }
});

app.post("/users", async (req, res) => {
  try {
    const query = { email: req.body.email };
    const existingUser = await usersCollection.findOne(query);
    if (existingUser) {
      return res.send({ message: "user already exist", userId: null });
    }
    const userDoc = req.body;
    const result = await usersCollection.insertOne(userDoc);
    res.send(result);
  } catch (error) {
    console.log("Error posting users data :", error);
    res.status(500).send({ message: "users data post problem" });
  }
});

app.delete("/users/:id", async (req, res) => {
  try {
    const query = { _id: new ObjectId(req.params.id) };
    const result = await usersCollection.deleteOne(query);
    res.send(result);
  } catch (error) {
    console.log("Error deleting users data :", error);
    res.status(500).send({ message: "users data delete problem" });
  }
});

// ***ADMIN USERS COLLECTION
app.get("/users/admin/:email", verifyToken, async (req, res) => {
  try {
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "forbidden access" });
    }
    const query = { email: req.params.email };
    const user = await usersCollection.findOne(query);
    let admin = false;
    if (user) {
      admin = user?.role === "admin";
    }
    res.send({ admin });
  } catch (error) {
    console.log("Error getting admin users data :", error);
    res.status(500).send({ message: "users admin data get problem" });
  }
});

app.patch("/users/admin/:id", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const query = { _id: new ObjectId(req.params.id) };
    const updateDoc = {
      $set: {
        role: "admin",
      },
    };
    const result = await usersCollection.updateOne(query, updateDoc);
    res.send(result);
  } catch (error) {
    console.log("Error patching admin users data :", error);
    res.status(500).send({ message: "users admin data patch problem" });
  }
});

// ***MENUS COLLECTION
app.get("/menus", async (req, res) => {
  try {
    const menusData = await menusCollection.find().toArray();
    res.send(menusData);
  } catch (error) {
    console.log("Error getting menus data :", error);
    res.status(500).send({ message: "menus data get problem" });
  }
});

app.get("/menus/:id", async (req, res) => {
  try {
    const query = { _id: new ObjectId(req.params.id) };
    const result = await menusCollection.findOne(query);
    res.send(result);
  } catch (error) {
    console.log("Error getting single menu data :", error);
    res.status(500).send({ message: "single menu data get problem" });
  }
});

app.post("/menus", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const menuItem = req.body;
    const result = await menusCollection.insertOne(menuItem);
    res.send(result);
  } catch (error) {
    console.log("Error posting menus data :", error);
    res.status(500).send({ message: "menus data post problem" });
  }
});

app.patch("/menus/:id", async (req, res) => {
  try {
    const menuItem = req.body;
    const query = { _id: new ObjectId(req.params.id) };
    const updateDoc = {
      $set: {
        name: menuItem.name,
        price: menuItem.price,
        recipe: menuItem.recipe,
        category: menuItem.category,
        image: menuItem.image,
      },
    };
    const result = await menusCollection.updateOne(query, updateDoc);
    res.send(result);
  } catch (error) {
    console.log("Error updating menus data :", error);
    res.status(500).send({ message: "menus data update problem" });
  }
});

app.delete("/menus/:id", verifyToken, verifyAdmin, async (req, res) => {
  try {
    const query = { _id: new ObjectId(req.params.id) };
    const result = await menusCollection.deleteOne(query);
    res.send(result);
  } catch (error) {
    console.log("Error deleting menus data :", error);
    res.status(500).send({ message: "menus data delete problem" });
  }
});

// ***REVIEWS COLLECTION
app.get("/reviews", async (req, res) => {
  try {
    const reviewsData = await reviewsCollection.find().toArray();
    res.send(reviewsData);
  } catch (error) {
    console.log("Error getting reviews data :", error);
    res.status(500).send({ message: "reviews data get problem" });
  }
});

// ***CARTS COLLECTION
app.get("/carts", async (req, res) => {
  try {
    // "?email=" have to match with req.query.email
    const query = { email: req.query.email };
    const cartsData = await cartsCollection.find(query).toArray();
    res.send(cartsData);
  } catch (error) {
    console.log("Error getting carts data :", error);
    res.status(500).send({ message: "carts data get problem" });
  }
});

app.post("/carts", async (req, res) => {
  try {
    const cartItem = req.body;
    const result = await cartsCollection.insertOne(cartItem);
    res.send(result);
  } catch (error) {
    console.log("Error posting carts data :", error);
    res.status(500).send({ message: "carts data get problem" });
  }
});

app.delete("/carts/:id", async (req, res) => {
  try {
    const query = { _id: new ObjectId(req.params.id) };
    const result = await cartsCollection.deleteOne(query);
    res.send(result);
  } catch (error) {
    console.log("Error deleting carts data :", error);
    res.status(500).send({ message: "carts data delete problem" });
  }
});

// ***PAYMENTS COLLECTION
app.get("/payments/:email", verifyToken, async (req, res) => {
  try {
    const query = { email: req.params.email };
    if (req.params.email !== req.decoded.email) {
      return res.status(403).send({ message: "unauthorized access" });
    }
    const result = await paymentsCollection.find(query).toArray();
    res.send(result);
  } catch (error) {
    console.log("Error getting history payment intent data :", error);
    res.status(500).send({ message: "payment history get problem" });
  }
});

app.post("/payments", async (req, res) => {
  try {
    const payment = req.body;
    const paymentResult = await paymentsCollection.insertOne(payment);
    // carefully delete each item from the cart
    console.log("payment info", payment);
    const query = {
      _id: {
        $in: payment.cartIds.map((id) => new ObjectId(id)),
      },
    };
    const deleteResult = await cartsCollection.deleteMany(query);
    res.send({ paymentResult, deleteResult });
  } catch (error) {
    console.log("Error posting payment saved data :", error);
    res.status(500).send({ message: "payment saved post problem" });
  }
});

app.post("/create-payment-intent", async (req, res) => {
  try {
    const { price } = req.body;
    const paymentIntent = await stripe.paymentIntents.create({
      amount: parseInt(price * 100),
      currency: "usd",
    });
    res.send({
      clientSecret: paymentIntent.client_secret,
    });
  } catch (error) {
    console.log("Error posting payment intent data :", error);
    res.status(500).send({ message: "payment intent post problem" });
  }
});

// ***STATS COLLECTION
app.get("/stats/admin", async (req, res) => {
  const usersCount = await usersCollection.estimatedDocumentCount();
  const menusCount = await menusCollection.estimatedDocumentCount();
  const paymentsCount = await paymentsCollection.estimatedDocumentCount();

  // const paymentsInfo = await paymentsCollection.find().toArray();
  // console.log(paymentsInfo);
  // const revenue = paymentsInfo.reduce(
  //   (total, payment) => total + payment.price,
  //   0,
  // );

  const revenueResult = await paymentsCollection
    .aggregate([
      {
        $group: {
          _id: null,
          totalRevenue: {
            $sum: "$price",
          },
        },
      },
    ])
    .toArray();

  const revenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue : 0;

  res.send({
    usersCount,
    menusCount,
    paymentsCount,
    revenue,
  });
});

// ===== STEP 9: Start everything =====
async function startServer() {
  try {
    // 1st: connect to the database
    await connectToMongoDB();

    app.listen(port, () => {
      // 2nd: start the server
      console.log(`Server is running on port: ${port}`);
    });
  } catch (error) {
    // stop the program if something failed
    process.exit(1);
  }
}

startServer();

// ===== STEP 10: Clean shutdown =====
// When you press Ctrl + C, disconnect from the database before quitting
process.on("SIGINT", async () => {
  await disconnectFromMongoDB();
  process.exit(0);
});
