import bcrypt from 'bcryptjs';


async function hashPassword(password, saltRounds = 10) {
    return bcrypt.hash(password, saltRounds);
}


async function comparePassword(password, hashedPassword) {
    return bcrypt.compare(password, hashedPassword);
}


export { hashPassword, comparePassword };